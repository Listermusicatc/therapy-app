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

if (!admin.apps.length) {
  admin.initializeApp();
}

interface ExchangeTokenData {
  code: string;
  calendarType: 'google' | 'outlook';
  redirectUri: string;
}

interface RefreshTokenData {
  calendarType: 'google' | 'outlook';
}

export const exchangeCalendarToken = functions.https.onCall(async (data: ExchangeTokenData, context: functions.https.CallableContext) => {
  // Verify user is authenticated
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'User must be authenticated');
  }

  const { code, calendarType, redirectUri } = data;

  if (!code || !calendarType) {
    throw new functions.https.HttpsError('invalid-argument', 'Missing code or calendarType');
  }

  try {
    let tokenData;

    if (calendarType === 'google') {
      const clientId = functions.config().calendar.google_client_id;
      const clientSecret = functions.config().calendar.google_client_secret;

      const response = await axios.post('https://oauth2.googleapis.com/token', {
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      });

      tokenData = {
        accessToken: response.data.access_token,
        refreshToken: response.data.refresh_token,
        expiresIn: response.data.expires_in,
        tokenType: response.data.token_type,
      };
    } else if (calendarType === 'outlook') {
      const clientId = functions.config().calendar.outlook_client_id;
      const clientSecret = functions.config().calendar.outlook_client_secret;

      const response = await axios.post(
        'https://login.microsoftonline.com/common/oauth2/v2.0/token',
        new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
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
      throw new functions.https.HttpsError('invalid-argument', 'Invalid calendar type');
    }

    // Store token in Firestore
    const therapistRef = admin.firestore().collection('therapists').doc(context.auth.uid);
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

    return {
      success: true,
      message: `${calendarType} calendar connected successfully`,
    };
  } catch (error) {
    console.error('Token exchange error:', error);
    throw new functions.https.HttpsError(
      'internal',
      `Failed to exchange calendar token: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
});

export const refreshCalendarToken = functions.https.onCall(async (data: RefreshTokenData, context: functions.https.CallableContext) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'User must be authenticated');
  }

  const { calendarType } = data;

  try {
    const therapistRef = admin.firestore().collection('therapists').doc(context.auth.uid);
    const therapist = await therapistRef.get();

    if (!therapist.exists) {
      throw new functions.https.HttpsError('not-found', 'Therapist profile not found');
    }

    const refreshToken = therapist.data()?.[`${calendarType}CalendarRefreshToken`];

    if (!refreshToken) {
      throw new functions.https.HttpsError('not-found', 'No refresh token found');
    }

    let newTokenData: { accessToken: string; expiresIn: number } | undefined;

    if (calendarType === 'google') {
      const clientId = functions.config().calendar.google_client_id;
      const clientSecret = functions.config().calendar.google_client_secret;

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
      const clientId = functions.config().calendar.outlook_client_id;
      const clientSecret = functions.config().calendar.outlook_client_secret;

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
      throw new functions.https.HttpsError('internal', 'Failed to refresh token');
    }

    // Update token
    await therapistRef.update({
      [`${calendarType}CalendarToken`]: newTokenData.accessToken,
      [`${calendarType}CalendarExpiresAt`]: admin.firestore.Timestamp.fromDate(
        new Date(Date.now() + newTokenData.expiresIn * 1000)
      ),
    });

    return {
      success: true,
      accessToken: newTokenData.accessToken,
    };
  } catch (error) {
    console.error('Token refresh error:', error);
    throw new functions.https.HttpsError(
      'internal',
      `Failed to refresh calendar token: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
});
