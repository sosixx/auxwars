const pools={
 Classic:'House|Techno|Drum and Bass|Hip-Hop|Rap|Pop|Rock|Indie|Jazz|Soul|Funk|Disco|Reggae|Dubstep|Garage|R&B|Metal|Punk|Country|Ambient|Electronic|Trance|Classical|Blues|Grime|Dancehall|Afrobeats'.split('|'),
 Underground:[
 'Minimal House|Microhouse|Deep House|Acid House|Chicago House|French House|Afro House|Garage House|Italo House|Ghetto House|Progressive House|Tribal House|Tech House|Lo-Fi House',
 'Detroit Techno|Dub Techno|Hardgroove|Hypnotic Techno|Minimal Techno|Industrial Techno|Acid Techno|Ambient Techno|Electro|Detroit Electro|Electroclash|EBM|Goa Trance|Psytrance|Acid Trance',
 'Speed Garage|UK Funky|2-Step Garage|Bassline|Future Garage|Deep Dubstep|140|Breakbeat|Acid Breaks|Nu Skool Breaks|Broken Beat|Big Beat|Breakstep|Funky Breaks',
 'Jungle|Atmospheric Jungle|Deep Rollers|Liquid Drum and Bass|Neurofunk|Techstep|Halftime|Ragga Jungle|Drumfunk|Jump Up|Darkside Jungle|Jungle Tekno|Breakcore|UK Hardcore|Happy Hardcore|Gabber|Hardstyle|Speedcore',
 'Dub Reggae|Roots Reggae|Steppers|Rocksteady|Lovers Rock|Ska|Digital Dancehall|Dub Poetry|Trip Hop|Boom Bap|Memphis Rap|Plugg|Cloud Rap|G-Funk|Chopped and Screwed|Jazz Rap|Abstract Hip-Hop|Crunk|Phonk|Hyphy|UK Drill|Turntablism|Rage Rap',
 'Jazz Fusion|Bebop|Free Jazz|Hard Bop|Spiritual Jazz|Acid Jazz|Rare Groove|Northern Soul|Neo Soul|New Jack Swing|Quiet Storm|Boogie|Italo Disco|Nu Disco|Hi-NRG|Balearic Beat',
 'IDM|Glitch|Drone|Dark Ambient|Musique Concrète|Deconstructed Club|Vaporwave|Witch House|Footwork|Juke|Jersey Club|Baltimore Club|Baile Funk|Gqom|Kuduro|Amapiano|Highlife|Afrobeat|Bossa Nova|Post-Punk|Shoegaze|Math Rock|Post-Rock|No Wave|Dream Pop|Krautrock|Dub Metal|Sludge Metal|Grindcore'
 ].join('|').split('|')
}
const poolNames=Object.keys(pools)
const defaults={public:false,pool:'Classic',rounds:5,search:90,listen:60,ranked:false}
const policyVersion='2026-12-12.1'
