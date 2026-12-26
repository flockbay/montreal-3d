#!/bin/zsh
# person_sheet.sh <rocketbox folder> <output folder> <name>…: the clothes, head and hair of each person in one picture.
# Clothes on top, then the head and the hair side by side: 512 by 768, and half of that for phones.
# A name with a + gives 1024 by 1536, for someone who is seen from close by.
set -e
from=$1 to=$2; shift 2
base=$(mktemp).png
for name in $@; do
  size=512; [[ $name == *+ ]] && size=1024
  name=${name%+}; half=$((size/2)) d=$from/raw/$name
  body=($d/*body*.png) head=($d/*head*.png(N)) hair=($d/*opacity*.png(N))
  magick -size ${size}x$((size*3/2)) xc:'rgba(60,45,35,0)' \
    \( $body[1] -alpha off -resize ${size}x${size}! \) -geometry +0+0 -compose over -composite PNG32:$base
  [[ -n $head ]] && magick $base \( $head[1] -alpha off -resize ${half}x${half}! \) -geometry +0+$size -composite PNG32:$base
  [[ -n $hair ]] && magick $base \( $hair[1] -resize ${half}x${half}! \) -geometry +$half+$size -compose copy -composite PNG32:$base
  how=(-quality 82 -define webp:alpha-quality=80 -define webp:exact=true)
  if [[ $size == 1024 ]]; then
    magick $base $how $to/$name-fine.webp
    magick $base -resize 50% $how $to/$name-fine-phone.webp
  else
    magick $base $how $to/$name.webp
    magick $base -resize 50% $how $to/$name-phone.webp
  fi
done
rm $base
