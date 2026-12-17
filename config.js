/*
 * PODEŠAVANJA SAJTA
 *
 * API_URL: adresa Google skripte (web aplikacija iz Apps Script-a, završava se sa /exec).
 * GOOGLE_CLIENT_ID: "Client ID" iz Google Cloud konzole (za prijavu Google nalogom).
 *
 * Dok je API_URL prazan, sajt radi u DEMO režimu: sve se čuva samo u ovom pregledaču,
 * a i prijava na Google je samo odglumljena. Tako možeš da isprobaš kako izgleda.
 */
window.USPOMENE_CONFIG = {
  API_URL: '',
  GOOGLE_CLIENT_ID: '',
  NAZIV: 'Uspomene sa putovanja',
  MAX_VIDEO_MB: 2000,
};
