const pools={
'House & Techno':'Deep House|Minimal House|Microhouse|Acid House|Chicago House|Detroit Techno|Dub Techno|Hardgroove|Tech House|Afro House|Progressive House|French House|Italo House|Ambient Techno|Industrial Techno|Minimal Techno|Ghetto House|Disco House|Lo-Fi House|Hard Techno|Tribal House|Garage House|Electro House|Melodic Techno|Organ House|Acid Techno',
'UK Underground':'UK Garage|Speed Garage|Jungle|Drum and Bass|Liquid DnB|Deep Rollers|Jump Up|Dubstep|140|Grime|Breakbeat|UK Funky|Bassline|2-Step|Darkside|Hardcore Breaks|Drill|UK Bass|Neurofunk|Ragga Jungle|Dubwise|UK Hardcore|Dub Reggae|Breakstep|Intelligent DnB|Wonky|Drumfunk',
'Hip-Hop':'Boom Bap|Memphis Rap|Plugg|Cloud Rap|Jazz Rap|Trap|G-Funk|East Coast Rap|West Coast Rap|Conscious Rap|Abstract Hip-Hop|Lo-Fi Hip-Hop|Crunk|Phonk|Southern Hip-Hop|Grime|Drill|Alternative Hip-Hop|Turntablism|Hyphy|Rage Rap|Chopped and Screwed',
'Old School':'Jazz Fusion|Soul|Funk|Disco|Boogie|Northern Soul|Bebop|Hard Bop|Cool Jazz|Psychedelic Rock|Motown|Ska|Rocksteady|Reggae|Dub Reggae|Afrobeat|Highlife|Classic Rock|Blues|Rock and Roll|New Wave|Post-Punk|Synthpop|Italo Disco|Electro|Swing|Bossa Nova|New Jack Swing|Quiet Storm|Rare Groove',
Experimental:'Ambient|Experimental Electronic|Trip Hop|Drone|Noise|IDM|Glitch|Vaporwave|Musique Concrète|Dark Ambient|Math Rock|Free Jazz|Art Pop|Avant-Garde Metal|Shoegaze|Post-Rock|Hyperpop|Industrial|Plunderphonics|Electroacoustic|Breakcore|Deconstructed Club',
Mainstream:'Pop|Dance Pop|Indie Rock|R&B|Country|Rock|K-Pop|J-Pop|Reggaeton|Latin Pop|Afrobeats|Amapiano|Dancehall|EDM|Pop Punk|Indie Pop|Folk|Metal|Alternative Rock|Neo Soul|Singer-Songwriter|Contemporary R&B|House|Trance|Bachata|Salsa|Pop Rap|Disco Pop|Gospel|Grunge',
'Underground Electronic':'Footwork|Juke|Gqom|Kuduro|Jersey Club|Baltimore Club|Electroclash|Gabber|Hardstyle|Psytrance|Goa Trance|Acid Trance|Balearic Beat|Downtempo|Nu Disco|Happy Hardcore|Leftfield Bass|EBM|Witch House|Skweee|Future Garage|Wave|Hard Dance|Baile Funk'
}
for(const k in pools)pools[k]=pools[k].split('|')
pools['All Genres']=[...new Set(Object.values(pools).flat())]
pools['Underground Electronic'].push(...pools['House & Techno'],...pools['UK Underground'])
const poolNames=['All Genres','Underground Electronic','House & Techno','UK Underground','Hip-Hop','Old School','Experimental','Mainstream','Custom Genre Pool']
const defaults={public:false,pool:'All Genres',custom:[],rounds:5,search:90,listen:30,ranked:false}

