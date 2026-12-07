/* config.js - the only place with project settings. The publishable (anon) key is public by design; NEVER put the service_role key here. */
window.CFG = {
  SUPABASE_URL:'https://imuqbavvaexyryaetdzo.supabase.co',
  SUPABASE_ANON_KEY:'sb_publishable_p4tRbZMfqV5gBymw-TKkgw_w2cFfKsl',
  FUNC:'swift-api',   /* name of the Edge Function (Supabase > Edge Functions); source = supabase/functions/bec-auth/index.ts */
  /* LOGO: assets/bharat-logo.svg. Used in the header, reports, PDF and the app icon. */
  LOGO:'assets/bharat-logo.svg',
  ORG:'Bharat Education Center', TEACHER:'Chetan Soni', PHONE:'+91 99986 42506',
  SLOGAN:'Learn daily. Revise on schedule. Grow every day.'
};
