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

import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import axios from 'axios';
import cors from 'cors';
import express from 'express';

if (!admin.apps.length) {
  admin.initializeApp();
}

const app = express();
const corsHandler = cors({ origin: true });

interface ExchangeTokenData {
  code: string;
  calendarType: 'google' | 'outlook';
  redirectUri: string;
  uid: string;
  codeVerifier?: string;
}

app.options('*', corsHandler);

app.post('/exchange', corsHandler, async (req: express.Request, res: express.Response) => {
  try {
    const { code, calendarType, redirectUri, uid, codeVerifier } = req.body as ExchangeTokenData;

    if (!code || !calendarType || !uid) {
      return res.status(400).json({ error: 'Missing required fields (code, calendarType, uid)' });
    }

    let tokenData;

    if (calendarType === 'google') {
      const clientId = functions.config().calendar?.google_client_id;
      const clientSecret = functions.config().calendar?.google_client_secret;

      if (!clientId || !clientSecret) {
        return res.status(500).json({ error: 'Google credentials not configured' });
      }

      if (!codeVerifier) {
        return res.status(400).json({ error: 'Missing code verifier for PKCE exchange' });
      }

      const response = await axios.post(
        'https://oauth2.googleapis.com/token',
        new URLSearchParams({
          code,
          code_verifier: codeVerifier,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri || 'http://localhost:3000/calendar-callback',
          grant_type: 'authorization_code',
        }),
        {
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        }
      );

      tokenData = {
        accessToken: response.data.access_token,
        refreshToken: response.data.refresh_token,
        expiresIn: response.data.expires_in,
        tokenType: response.data.token_type,
      };
    } else if (calendarType === 'outlook') {
      const clientId = functions.config().calendar?.outlook_client_id;
      const clientSecret = functions.config().calendar?.outlook_client_secret;

      if (!clientId || !clientSecret) {
        return res.status(500).json({ error: 'Outlook credentials not configured' });
      }

      const response = await axios.post(
        'https://login.microsoftonline.com/common/oauth2/v2.0/token',
        new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri || 'http://localhost:3000/calendar-callback',
          grant_type: 'authorization_code',
          scope: 'Calendars.ReadWrite offline_access',
        })
      );

      tokenData = {
        accessToken: response.data.access_token,
        refreshToken: response.data.refresh_token,
        expiresIn: response.data.expires_in,
        tokenType: response.data.token_type,
      };
    } else {
      return res.status(400).json({ error: 'Invalid calendar type' });
    }

    // Store token in Firestore
    const therapistRef = admin.firestore().collection('therapists').doc(uid);
    await therapistRef.update({
      [`${calendarType}CalendarToken`]: tokenData.accessToken,
      [`${calendarType}CalendarRefreshToken`]: tokenData.refreshToken,
      [`${calendarType}CalendarExpiresAt`]: admin.firestore.Timestamp.fromDate(
        new Date(Date.now() + tokenData.expiresIn * 1000)
      ),
      calendarConnected: true,
      calendarType,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    return res.json({
      success: true,
      message: `${calendarType} calendar connected successfully`,
    });
  } catch (error: unknown) {
    const status = axios.isAxiosError(error) && error.response?.status ? error.response.status : 500;
    const reason = axios.isAxiosError(error)
      ? error.response?.data || error.message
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

app.post('/refresh', corsHandler, async (req: express.Request, res: express.Response) => {
  try {
    const { calendarType, uid } = req.body as { calendarType: string; uid: string };

    if (!calendarType || !uid) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const therapistRef = admin.firestore().collection('therapists').doc(uid);
    const therapist = await therapistRef.get();

    if (!therapist.exists) {
      return res.status(404).json({ error: 'Therapist profile not found' });
    }

    const refreshToken = therapist.data()?.[`${calendarType}CalendarRefreshToken`];

    if (!refreshToken) {
      return res.status(404).json({ error: 'No refresh token found' });
    }

    let newTokenData: { accessToken: string; expiresIn: number } | undefined;

    if (calendarType === 'google') {
      const clientId = functions.config().calendar?.google_client_id;
      const clientSecret = functions.config().calendar?.google_client_secret;

      if (!clientId || !clientSecret) {
        return res.status(500).json({ error: 'Google credentials not configured' });
      }

      const response = await axios.post('https://oauth2.googleapis.com/token', {
        refresh_token: refreshToken,
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'refresh_token',
      });

      newTokenData = {
        accessToken: response.data.access_token,
        expiresIn: response.data.expires_in,
      };
    } else if (calendarType === 'outlook') {
      const clientId = functions.config().calendar?.outlook_client_id;
      const clientSecret = functions.config().calendar?.outlook_client_secret;

      if (!clientId || !clientSecret) {
        return res.status(500).json({ error: 'Outlook credentials not configured' });
      }

      const response = await axios.post(
        'https://login.microsoftonline.com/common/oauth2/v2.0/token',
        new URLSearchParams({
          refresh_token: refreshToken,
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: 'refresh_token',
        })
      );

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
      [`${calendarType}CalendarExpiresAt`]: admin.firestore.Timestamp.fromDate(
        new Date(Date.now() + newTokenData.expiresIn * 1000)
      ),
    });

    return res.json({
      success: true,
      accessToken: newTokenData.accessToken,
    });
  } catch (error) {
    console.error('Token refresh error:', error);
    return res.status(500).json({
      error: `Failed to refresh calendar token: ${error instanceof Error ? error.message : 'Unknown error'}`,
    });
  }
});

export const exchangeCalendarToken = functions.https.onRequest(app);
