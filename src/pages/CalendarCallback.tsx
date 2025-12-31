import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

const CalendarCallback: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState('Processing...');

  useEffect(() => {
    const handleCallback = async () => {
      try {
        const code = searchParams.get('code');
        const state = searchParams.get('state');
        const error = searchParams.get('error');
        const errorDescription = searchParams.get('error_description');

        if (error) {
          setStatus(`Error: ${error} - ${errorDescription || 'Authorization denied'}`);
          if (window.opener) {
            window.opener.postMessage({
              type: 'CALENDAR_ERROR',
              error: errorDescription || error
            }, window.location.origin);
          }
          setTimeout(() => window.close(), 3000);
          return;
        }

        if (!code) {
          setStatus('No authorization code received');
          if (window.opener) {
            window.opener.postMessage({
              type: 'CALENDAR_ERROR',
              error: 'No authorization code received'
            }, window.location.origin);
          }
          setTimeout(() => window.close(), 3000);
          return;
        }

        // Determine calendar type from state
        const isGoogle = state === 'google_calendar';
        const isOutlook = state === 'outlook_calendar';

        // Send authorization code to parent window
        if (window.opener) {
          window.opener.postMessage({
            type: isGoogle ? 'GOOGLE_CALENDAR_AUTH_CODE' : 'OUTLOOK_CALENDAR_AUTH_CODE',
            code: code,
            state: state
          }, window.location.origin);
          setStatus('Authorization successful! Closing...');
          setTimeout(() => window.close(), 2000);
        } else {
          setStatus('Parent window not found. Please try again.');
        }
      } catch (error) {
        console.error('Callback error:', error);
        setStatus('An error occurred during authorization');
        setTimeout(() => window.close(), 3000);
      }
    };

    handleCallback();
  }, [searchParams]);

  return (
    <div style={{ 
      display: 'flex', 
      justifyContent: 'center', 
      alignItems: 'center', 
      height: '100vh',
      fontFamily: 'Arial, sans-serif',
      backgroundColor: '#f5f5f5'
    }}>
      <div style={{ 
        textAlign: 'center',
        backgroundColor: 'white',
        padding: '2rem',
        borderRadius: '8px',
        boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
      }}>
        <h2>Calendar Authorization</h2>
        <p>{status}</p>
        <p style={{ fontSize: '0.9rem', color: '#666' }}>This window will close automatically...</p>
      </div>
    </div>
  );
};

export default CalendarCallback;
