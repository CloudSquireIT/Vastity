<?php
// Vastity: serve i dati aggiornabili dell'app con l'intestazione CORS.
$files = ['version.json', 'exoplanets.json', 'deepsky.json', 'galaxy-photos.json', 'smallbodies.json'];
$f = isset($_GET['f']) ? $_GET['f'] : '';
if (!in_array($f, $files, true) || !is_file(__DIR__ . '/' . $f)) { http_response_code(404); exit; }
header('Access-Control-Allow-Origin: *');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: ' . ($f === 'version.json' ? 'no-cache' : 'public, max-age=86400'));
readfile(__DIR__ . '/' . $f);
