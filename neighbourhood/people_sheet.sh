#!/bin/zsh
# people_sheet.sh <people folder> <output folder>: the clothes, head and hair of everyone in one picture.
# Each person has 512 by 768: clothes on top, then the head and the hair side by side. Eight in a row.
set -e
work=$(mktemp -d); k=0
for d in $1/raw/*(/); do
  body=($d/*body*.png) head=($d/*head*.png) hair=($d/*opacity*.png(N))
  magick -size 512x768 xc:'rgba(60,45,35,0)' \
    \( $body[1] -alpha off -resize 512x512! \) -geometry +0+0 -compose over -composite \
    \( $head[1] -alpha off -resize 256x256! \) -geometry +0+512 -composite \
    PNG32:$work/base.png
  [[ -n $hair ]] && magick $work/base.png \( $hair[1] -resize 256x256! \) -geometry +256+512 -compose copy -composite PNG32:$work/base.png
  mv $work/base.png $work/$(printf %02d $k).png; k=$((k+1))
done
montage $work/*.png -background none -tile 8x -geometry 512x768+0+0 PNG32:$work/all.png
magick $work/all.png -quality 82 -define webp:alpha-quality=80 -define webp:exact=true $2/sheet.webp
magick $work/all.png -resize 50% -quality 82 -define webp:alpha-quality=80 -define webp:exact=true $2/sheet-phone.webp
rm -r $work
