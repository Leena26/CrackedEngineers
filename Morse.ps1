param([Parameter(Mandatory)][string]$WavPath)
# The challenge recording is mono 8-bit PCM at 8000 Hz; each window is 10 ms.
$b=[IO.File]::ReadAllBytes((Resolve-Path $WavPath).Path)
$last=$false
$n=0
$r=for($i=44;$i -lt $b.Length-80;$i+=80){$s=[math]::Abs($b[$i+20]-128)+[math]::Abs($b[$i+23]-128) -gt 16;if($s -ne $last){if($last){$n}else{-$n};$last=$s;$n=0};$n++}
if($last){$r+=$n}
$code=''
$out=''
$digits=@('-----','.----','..---','...--','....-','.....','-....','--...','---..','----.')
foreach($v in $r+@(-168)){if($v -gt 0){if($v -gt 48){$code+='-'}else{$code+='.'}}elseif($v -lt -48){$out+=[array]::IndexOf($digits,$code);$code='';if($v -lt -120){$out+=' '}}}
$out

$groups=$out.Trim() -split " "
[array]::Reverse($groups)
$groups -join " "
