<?php

// php build.php: makes dist/Automatio-<version>.zip from src, ready for FOSSBilling's folder "modules".
$source = __DIR__ . '/src';
$version = json_decode(file_get_contents("$source/manifest.json"), true)['version'];
@mkdir(__DIR__ . '/dist');
$file = __DIR__ . "/dist/Automatio-$version.zip";
$zip = new ZipArchive();
$zip->open($file, ZipArchive::CREATE | ZipArchive::OVERWRITE);
$found = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($source, FilesystemIterator::SKIP_DOTS));
foreach ($found as $path) {
    $zip->addFile($path, substr($path, strlen($source) + 1));
}
$zip->close();
echo "$file\n";
