import { createClient } from '@supabase/supabase-js';

// The Android WebView loads this local bundle before the app bootstrap.
// Only the public browser client factory is exposed; service-role credentials
// and Firebase service-account secrets remain server-side.
window.supabase = Object.freeze({ createClient });
