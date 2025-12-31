# Calendar API Integration

The therapist dashboard now supports integration with Google Calendar and Outlook Calendar for seamless appointment synchronization.

## Features

✅ **Connect External Calendars** - Link your Google or Outlook calendar securely with OAuth 2.0
✅ **Two-Way Token Management** - Automatic token refresh with Cloud Functions
✅ **Sync Appointments** - Sync confirmed and pending appointments to your calendar
✅ **Export to .ics** - Download appointments as iCalendar file for manual import
✅ **Secure** - Uses PKCE authorization flow for enhanced security

## Architecture

- **Frontend**: OAuth authorization code flow with PKCE
- **Backend**: Firebase Cloud Functions handle secure token exchange
- **Storage**: Tokens stored securely in Firestore with encryption
- **APIs**: Google Calendar API v3, Microsoft Graph API v1.0

## Prerequisites

- Firebase project with Cloud Functions enabled
- Node.js 16+ for Firebase CLI
- Google Cloud project (for Google Calendar)
- Microsoft Azure subscription (for Outlook Calendar)

## Setup Instructions

### 1. Deploy Cloud Functions

First, install dependencies in the functions directory:

```bash
cd functions
npm install axios
cd ..
```

Deploy the calendar token exchange function:

```bash
firebase deploy --only functions:exchangeCalendarToken
```

Configure environment variables:

```bash
# Google Calendar credentials
firebase functions:config:set calendar.google_client_id="YOUR_GOOGLE_CLIENT_ID"
firebase functions:config:set calendar.google_client_secret="YOUR_GOOGLE_CLIENT_SECRET"

# Outlook Calendar credentials  
firebase functions:config:set calendar.outlook_client_id="YOUR_OUTLOOK_CLIENT_ID"
firebase functions:config:set calendar.outlook_client_secret="YOUR_OUTLOOK_CLIENT_SECRET"
```

Redeploy functions:

```bash
firebase deploy --only functions
```

### 2. Google Calendar API Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing one
3. Enable the **Google Calendar API**:
   - Navigate to "APIs & Services" > "Library"
   - Search for "Google Calendar API"
   - Click "Enable"
4. Create OAuth 2.0 credentials:
   - Go to "APIs & Services" > "Credentials"
   - Click "Create Credentials" > "OAuth client ID"
   - Select "Web application"
   - Add authorized redirect URIs:
     - `http://localhost:3000/calendar-callback` (development)
     - `https://yourdomain.com/calendar-callback` (production)
   - Copy the **Client ID** and **Client Secret**
5. Add to Firebase environment variables:
   ```bash
   firebase functions:config:set calendar.google_client_id="YOUR_CLIENT_ID"
   firebase functions:config:set calendar.google_client_secret="YOUR_CLIENT_SECRET"
   ```

### 3. Outlook Calendar API Setup

1. Go to [Azure Portal](https://portal.azure.com/)
2. Navigate to "Azure Active Directory" > "App registrations"
3. Click "New registration":
   - Name: "Therapy App Calendar"
   - Supported account types: "Accounts in any organizational directory and personal Microsoft accounts"
4. After creation, copy the **Application (client) ID**
5. Go to "Certificates & secrets":
   - Create a new **Client secret**
   - Copy the value (you can't view it again)
6. Go to "API permissions":
   - Add "Microsoft Graph" > "Delegated permissions"
   - Select **Calendars.ReadWrite**
   - Grant admin consent
7. Go to "Authentication":
   - Add a new Redirect URI (Web): 
     - `http://localhost:3000/calendar-callback` (development)
     - `https://yourdomain.com/calendar-callback` (production)
8. Add to Firebase environment variables:
   ```bash
   firebase functions:config:set calendar.outlook_client_id="YOUR_CLIENT_ID"
   firebase functions:config:set calendar.outlook_client_secret="YOUR_CLIENT_SECRET"
   ```

### 4. Frontend Configuration

Add to `.env`:

```
# Google Calendar
REACT_APP_GOOGLE_CLIENT_ID=your-google-client-id-here.apps.googleusercontent.com

# Outlook Calendar
REACT_APP_OUTLOOK_CLIENT_ID=your-outlook-client-id-here
```

Restart the development server:

```bash
npm start
```

## Usage

### For Therapists

1. **Connect Calendar**:
   - Navigate to Therapist Dashboard > Appointment Calendar
   - Click "🔗 Connect Google Calendar" or "🔗 Connect Outlook Calendar"
   - Authorize the app (popup window)
   - Connection status shows "✓ Google Connected" or "✓ Outlook Connected"

2. **Sync Appointments**:
   - All upcoming confirmed and pending appointments are eligible for sync
   - Click "🔄 Sync to Calendar" to push appointments
   - Events are created with:
     - Title: "Therapy Session with [Client Name]"
     - Time: Appointment date and time (1 hour duration)
     - Description: Appointment status
     - All day: No (specific time slot)

3. **Disconnect Calendar**:
   - Click "✕ Disconnect" to revoke access
   - All tokens are deleted from the database
   - Previously synced events remain in your calendar

4. **Export .ics File**:
   - Click "📅 Export .ics" to download an iCalendar file
   - Open/import with any calendar application
   - Works offline, no account needed

## Security

### OAuth Flow
- Uses Authorization Code Flow (most secure for web apps)
- PKCE (Proof Key for Code Exchange) enabled for extra protection
- No client secrets exposed in frontend code
- Token exchange happens server-side via Cloud Functions

### Token Storage
- Access tokens stored in Firestore
- Refresh tokens stored encrypted
- Tokens never exposed to browser local storage
- Automatic refresh before expiration (5 minutes buffer)

### Best Practices
- Redirect URIs must match exactly (case-sensitive)
- Use HTTPS in production
- Regularly audit connected apps in Google/Microsoft accounts
- Disconnect unused calendar connections

## Troubleshooting

### "Google Calendar not configured"
- Ensure `REACT_APP_GOOGLE_CLIENT_ID` is set in `.env`
- Run `npm start` or restart dev server after adding variable
- Check that it matches the Client ID from Google Console

### "Failed to exchange calendar token"
- Verify redirect URI matches exactly in Google/Microsoft console
- Ensure Cloud Functions are deployed
- Check function environment variables: `firebase functions:config:get`
- Check Cloud Function logs: `firebase functions:log`

### "Popup blocked"
- Allow popups for this site in browser settings
- OAuth requires a popup window for authorization

### "Events not syncing"
- Appointments must have status "confirmed" or "pending"
- Appointment date must be in the future
- Verify calendar API permissions in Google/Microsoft console
- Check browser network tab for API errors

### "Token expired" error
- Function automatically attempts refresh
- If issues persist, disconnect and reconnect calendar
- Check Cloud Function logs for refresh errors

## API Limits

- **Google Calendar**: 1,000,000 queries/day
- **Outlook Calendar**: Standard Graph API limits
- **Cloud Functions**: 125,000 GB-seconds/month (free tier)
- Batch sync to stay within limits (max 100 events per sync)

## Future Enhancements

- [ ] Two-way sync (import from calendar to app)
- [ ] Automatic sync on appointment creation
- [ ] Calendar availability import
- [ ] Conflict detection
- [ ] Multiple calendar support (sync to different calendars)
- [ ] Custom event templates
- [ ] iCal subscription URL
- [ ] Calendar sharing with clients

## Support

For issues:
1. Check [Google Calendar API docs](https://developers.google.com/calendar/api/guides/overview)
2. Check [Microsoft Graph docs](https://learn.microsoft.com/en-us/graph/api/resources/calendar?view=graph-rest-1.0)
3. Review Firebase Cloud Functions [documentation](https://firebase.google.com/docs/functions)
4. Check browser console for detailed error messages
