Add-Type -AssemblyName System.Drawing
$srcPath = 'C:\Users\MOHNEESH GUPTA\.gemini\antigravity-ide\brain\ec3f3dd9-103c-4c4a-9ffc-ffabcd340f06\autoquill_icon_1790177546529.jpg'
$destDir = 'c:\Users\MOHNEESH GUPTA\Documents\vs code\Useful Projects\FormFill Extension\src\assets'
if (-not (Test-Path $destDir)) { New-Item -ItemType Directory -Path $destDir -Force }
$src = [System.Drawing.Image]::FromFile($srcPath)
foreach ($size in @(16, 48, 128)) {
    $bmp = New-Object System.Drawing.Bitmap($size, $size)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.DrawImage($src, 0, 0, $size, $size)
    $g.Dispose()
    $outPath = Join-Path $destDir ("icon-" + $size + ".png")
    $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Host "Created $outPath"
}
$src.Dispose()
Write-Host "Done!"
