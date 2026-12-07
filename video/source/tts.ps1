# Records one WAV per scene with the Windows Zira voice.
param([string]$Dir)
Add-Type -AssemblyName System.Speech
$scenes = Get-Content (Join-Path $Dir "scenes.json") -Raw -Encoding UTF8 | ConvertFrom-Json
$audio = Join-Path $Dir "audio"
New-Item -ItemType Directory -Force $audio | Out-Null
foreach ($s in $scenes) {
    $v = New-Object System.Speech.Synthesis.SpeechSynthesizer
    $v.SelectVoice("Microsoft Zira Desktop")
    $v.Rate = 0
    $v.SetOutputToWaveFile((Join-Path $audio "$($s.id).wav"))
    $v.Speak($s.say)
    $v.Dispose()
    "recorded $($s.id)"
}
