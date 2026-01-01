"use strict";
/**
 * Cloud Function to exchange authorization codes for access tokens
 * Deploy with: firebase deploy --only functions:exchangeCalendarToken
 *
 * Set environment variables:
 * firebase functions:config:set calendar.google_client_id="YOUR_ID"
 * firebase functions:config:set calendar.google_client_secret="YOUR_SECRET"
 * firebase functions:config:set calendar.outlook_client_id="YOUR_ID"
 * firebase functions:config:set calendar.outlook_client_secret="YOUR_SECRET"
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.exchangeCalendarToken = void 0;
const functions = __importStar(require("firebase-functions"));
const admin = __importStar(require("firebase-admin"));
const axios_1 = __importDefault(require("axios"));
const cors_1 = __importDefault(require("cors"));
const express_1 = __importDefault(require("express"));
if (!admin.apps.length) {
    admin.initializeApp();
}
const app = (0, express_1.default)();
const corsHandler = (0, cors_1.default)({ origin: true });
app.options('*', corsHandler);
app.post('/exchange', corsHandler, async (req, res) => {
    var _a, _b, _c, _d, _e, _f;
    try {
        const { code, calendarType, redirectUri, uid, codeVerifier } = req.body;
        if (!code || !calendarType || !uid) {
            return res.status(400).json({ error: 'Missing required fields (code, calendarType, uid)' });
        }
        let tokenData;
        if (calendarType === 'google') {
            const clientId = (_a = functions.config().calendar) === null || _a === void 0 ? void 0 : _a.google_client_id;
            const clientSecret = (_b = functions.config().calendar) === null || _b === void 0 ? void 0 : _b.google_client_secret;
            if (!clientId || !clientSecret) {
                return res.status(500).json({ error: 'Google credentials not configured' });
            }
            if (!codeVerifier) {
                return res.status(400).json({ error: 'Missing code verifier for PKCE exchange' });
            }
            const response = await axios_1.default.post('https://oauth2.googleapis.com/token', new URLSearchParams({
                code,
                code_verifier: codeVerifier,
                client_id: clientId,
                client_secret: clientSecret,
                redirect_uri: redirectUri || 'http://localhost:3000/calendar-callback',
                grant_type: 'authorization_code',
            }), {
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            });
            tokenData = {
                accessToken: response.data.access_token,
                refreshToken: response.data.refresh_token,
                expiresIn: response.data.expires_in,
                tokenType: response.data.token_type,
            };
        }
        else if (calendarType === 'outlook') {
            const clientId = (_c = functions.config().calendar) === null || _c === void 0 ? void 0 : _c.outlook_client_id;
            const clientSecret = (_d = functions.config().calendar) === null || _d === void 0 ? void 0 : _d.outlook_client_secret;
            if (!clientId || !clientSecret) {
                return res.status(500).json({ error: 'Outlook credentials not configured' });
            }
            const response = await axios_1.default.post('https://login.microsoftonline.com/common/oauth2/v2.0/token', new URLSearchParams({
                code,
                client_id: clientId,
                client_secret: clientSecret,
                redirect_uri: redirectUri || 'http://localhost:3000/calendar-callback',
                grant_type: 'authorization_code',
                scope: 'Calendars.ReadWrite offline_access',
            }));
            tokenData = {
                accessToken: response.data.access_token,
                refreshToken: response.data.refresh_token,
                expiresIn: response.data.expires_in,
                tokenType: response.data.token_type,
            };
        }
        else {
            return res.status(400).json({ error: 'Invalid calendar type' });
        }
        // Store token in Firestore
        const therapistRef = admin.firestore().collection('therapists').doc(uid);
        await therapistRef.update({
            [`${calendarType}CalendarToken`]: tokenData.accessToken,
            [`${calendarType}CalendarRefreshToken`]: tokenData.refreshToken,
            [`${calendarType}CalendarExpiresAt`]: admin.firestore.Timestamp.fromDate(new Date(Date.now() + tokenData.expiresIn * 1000)),
            calendarConnected: true,
            calendarType,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        return res.json({
            success: true,
            message: `${calendarType} calendar connected successfully`,
        });
    }
    catch (error) {
        const status = axios_1.default.isAxiosError(error) && ((_e = error.response) === null || _e === void 0 ? void 0 : _e.status) ? error.response.status : 500;
        const reason = axios_1.default.isAxiosError(error)
            ? ((_f = error.response) === null || _f === void 0 ? void 0 : _f.data) || error.message
            : error instanceof Error
                ? error.message
                : 'Unknown error';
        console.error('Token exchange error details:', reason);
        return res.status(status).json({
            error: 'Failed to exchange calendar token',
            details: reason,
        });
    }
});
app.post('/refresh', corsHandler, async (req, res) => {
    var _a, _b, _c, _d, _e;
    try {
        const { calendarType, uid } = req.body;
        if (!calendarType || !uid) {
            return res.status(400).json({ error: 'Missing required fields' });
        }
        const therapistRef = admin.firestore().collection('therapists').doc(uid);
        const therapist = await therapistRef.get();
        if (!therapist.exists) {
            return res.status(404).json({ error: 'Therapist profile not found' });
        }
        const refreshToken = (_a = therapist.data()) === null || _a === void 0 ? void 0 : _a[`${calendarType}CalendarRefreshToken`];
        if (!refreshToken) {
            return res.status(404).json({ error: 'No refresh token found' });
        }
        let newTokenData;
        if (calendarType === 'google') {
            const clientId = (_b = functions.config().calendar) === null || _b === void 0 ? void 0 : _b.google_client_id;
            const clientSecret = (_c = functions.config().calendar) === null || _c === void 0 ? void 0 : _c.google_client_secret;
            if (!clientId || !clientSecret) {
                return res.status(500).json({ error: 'Google credentials not configured' });
            }
            const response = await axios_1.default.post('https://oauth2.googleapis.com/token', {
                refresh_token: refreshToken,
                client_id: clientId,
                client_secret: clientSecret,
                grant_type: 'refresh_token',
            });
            newTokenData = {
                accessToken: response.data.access_token,
                expiresIn: response.data.expires_in,
            };
        }
        else if (calendarType === 'outlook') {
            const clientId = (_d = functions.config().calendar) === null || _d === void 0 ? void 0 : _d.outlook_client_id;
            const clientSecret = (_e = functions.config().calendar) === null || _e === void 0 ? void 0 : _e.outlook_client_secret;
            if (!clientId || !clientSecret) {
                return res.status(500).json({ error: 'Outlook credentials not configured' });
            }
            const response = await axios_1.default.post('https://login.microsoftonline.com/common/oauth2/v2.0/token', new URLSearchParams({
                refresh_token: refreshToken,
                client_id: clientId,
                client_secret: clientSecret,
                grant_type: 'refresh_token',
            }));
            newTokenData = {
                accessToken: response.data.access_token,
                expiresIn: response.data.expires_in,
            };
        }
        if (!newTokenData) {
            return res.status(500).json({ error: 'Failed to refresh token' });
        }
        // Update token
        await therapistRef.update({
            [`${calendarType}CalendarToken`]: newTokenData.accessToken,
            [`${calendarType}CalendarExpiresAt`]: admin.firestore.Timestamp.fromDate(new Date(Date.now() + newTokenData.expiresIn * 1000)),
        });
        return res.json({
            success: true,
            accessToken: newTokenData.accessToken,
        });
    }
    catch (error) {
        console.error('Token refresh error:', error);
        return res.status(500).json({
            error: `Failed to refresh calendar token: ${error instanceof Error ? error.message : 'Unknown error'}`,
        });
    }
});
exports.exchangeCalendarToken = functions.https.onRequest(app);
//# sourceMappingURL=exchangeCalendarToken.js.map