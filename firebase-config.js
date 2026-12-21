// Public Firebase Web configuration for Al-Mutamayiz Al-Aseel.
// The Firebase app name is intentionally scoped to the approved Al-Aseel Web application.
(function (root) {
  'use strict';
  root.ALASEEL_FIREBASE_APP_NAME = 'almotamayez-alaseel-falafel';
  root.ALASEEL_FIREBASE_EXPECTED_PROJECT_ID = 'almotamayezalaseel-2361a';
  root.ALASEEL_FIREBASE_CONFIG = {
    apiKey: 'AIzaSyDcuJpP5nWYWxoPxnA3yFULlWYM1N0p_uk',
    authDomain: 'almotamayezalaseel-2361a.firebaseapp.com',
    projectId: 'almotamayezalaseel-2361a',
    storageBucket: 'almotamayezalaseel-2361a.firebasestorage.app',
    messagingSenderId: '501594686543',
    appId: '1:501594686543:web:eb4b5317b0e0da7369d63a',
    measurementId: 'G-E9FQDVF9BB'
  };
  // Web config and the approved Service Account must point to the same Firebase project.
  root.ALASEEL_FIREBASE_PROJECT_MATCH = root.ALASEEL_FIREBASE_CONFIG.projectId === root.ALASEEL_FIREBASE_EXPECTED_PROJECT_ID;
  // Public VAPID key is only used to create browser push subscriptions.
  root.ALASEEL_FIREBASE_VAPID_KEY = 'BInYpa37jq59GDtDW0ha2BS0LHSkP-bld-GzRpk4r38qDxFJsalQcVCltPe29aqhmBGlugCxH4N-erakiadn7O8';
})(typeof self !== 'undefined' ? self : window);
