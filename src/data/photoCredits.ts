/** Autori e licenze delle foto in public/photos (miniature delle schede). Tutte utilizzabili anche
 *  commercialmente: pubblico dominio (NASA), CC BY / CC BY-SA con attribuzione. */
export interface PhotoCredit { id: string; credit: string; license: string; source: string }

const C = (id: string, file: string, credit: string, license: string): PhotoCredit =>
  ({ id, credit, license, source: 'https://commons.wikimedia.org/wiki/File:' + file });
const PD = 'Public domain';

export const photoCredits: PhotoCredit[] = [
  C('sun', "The_Sun_by_the_Atmospheric_Imaging_Assembly_of_NASA's_Solar_Dynamics_Observatory_-_20100819.jpg", 'NASA/SDO (AIA)', PD),
  C('mercury', 'Mercury_in_true_color.jpg', 'NASA/JHUAPL/Carnegie Institution of Washington', PD),
  C('venus', 'Venus-real_color.jpg', 'NASA/JPL (Mariner 10)', PD),
  C('earth', 'The_Earth_seen_from_Apollo_17.jpg', 'NASA/Apollo 17', PD),
  C('moon', 'FullMoon2010.jpg', 'Gregory H. Revera', 'CC BY-SA 3.0'),
  C('mars', 'OSIRIS_Mars_true_color.jpg', 'ESA & MPS for OSIRIS Team, MPS/UPD/LAM/IAA/RSSD/INTA/UPM/DASP/IDA', 'CC BY-SA 3.0 IGO'),
  C('jupiter', 'Jupiter_and_its_shrunken_Great_Red_Spot.jpg', 'NASA, ESA, A. Simon (GSFC)', PD),
  C('saturn', 'Saturn_during_Equinox.jpg', 'NASA/JPL/Space Science Institute', PD),
  C('uranus', 'Uranus2.jpg', 'NASA/JPL (Voyager 2)', PD),
  C('neptune', 'Neptune_-_Voyager_2_(29347980845)_flatten_crop.jpg', 'NASA/JPL, Kevin M. Gill', 'CC BY 2.0'),
  C('pluto', 'Pluto_in_True_Color_-_High-Res.jpg', 'NASA/JHUAPL/SwRI', PD),
  C('iss', 'International_Space_Station_after_undocking_of_STS-132.jpg', 'NASA/Crew of STS-132', PD),
  C('M1', 'Crab_Nebula.jpg', 'NASA, ESA, J. Hester, A. Loll (ASU)', PD),
  C('M8', 'Lagoon_Nebula_(ESO).jpg', 'ESO', 'CC BY 4.0'),
  C('M13', 'Messier_13.jpg', 'Wikimedia Commons', 'CC BY-SA'),
  C('M16', 'Eagle_nebula_pillars.jpg', 'NASA, J. Hester, P. Scowen (ASU)', PD),
  C('M17', 'Omega_Nebula.jpg', 'ESO', 'CC BY 4.0'),
  C('M20', 'Trifid.nebula.arp.750pix.jpg', 'Wikimedia Commons', 'CC BY-SA'),
  C('M27', 'M27_-_Dumbbell_Nebula.jpg', 'Wikimedia Commons', 'CC BY-SA'),
  C('M31', 'Andromeda_Galaxy_(with_h-alpha).jpg', 'Adam Evans', 'CC BY 2.0'),
  C('M33', 'VST_snaps_a_very_detailed_view_of_the_Triangulum_Galaxy.jpg', 'ESO', 'CC BY 4.0'),
  C('M42', 'Orion_Nebula_-_Hubble_2006_mosaic_18000.jpg', 'NASA, ESA, M. Robberto (STScI/ESA), HST Orion Treasury Project Team', PD),
  C('M45', 'Pleiades_large.jpg', 'NASA, ESA, AURA/Caltech, Palomar Observatory', PD),
  C('M51', 'Messier51_sRGB.jpg', 'NASA, ESA, S. Beckwith (STScI), Hubble Heritage Team', PD),
  C('M57', 'M57_The_Ring_Nebula.JPG', 'NASA, Hubble Heritage Team (STScI/AURA)', PD),
  C('M64', 'NGC_4826_-_HST.png', 'ESA/Hubble & NASA, Judy Schmidt', 'CC BY 4.0'),
  C('M81', 'Messier_81_HST.jpg', 'NASA, ESA, Hubble Heritage Team (STScI/AURA)', PD),
  C('M82', 'M82_HST_ACS_2006-14-a-large_web.jpg', 'NASA, ESA, Hubble Heritage Team (STScI/AURA)', PD),
  C('M87', 'Messier_87_Hubble_WikiSky.jpg', 'NASA/ESA, WikiSky', 'CC BY-SA'),
  C('M101', 'M101_hires_STScI-PRC2006-10a.jpg', 'NASA, ESA, K. Kuntz, F. Bresolin, J. Trauger, J. Mould, Y.-H. Chu', PD),
  C('M104', 'M104_ngc4594_sombrero_galaxy_hi-res.jpg', 'NASA, Hubble Heritage Team (STScI/AURA)', PD),
];
