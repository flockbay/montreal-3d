#!/bin/zsh
# cast_sheet.sh <rocketbox folder> <output folder> <name>…: the clothes, heads and hair of everyone in one picture.
# Eight people side by side, 512 by 768 each: clothes on top, then the head and the hair. Half of that for phones.
# How far clothes can be dyed, from person_bake.py, is where clothes would be see-through:
# from 30%, because a browser forgets the colour of what cannot be seen.
set -e
from=$1 to=$2; shift 2
work=$(mktemp -d)
n=0
for name in $@; do
  d=$from/raw/$name
  body=($d/*body*.png) head=($d/*head*.png(N)) hair=($d/*opacity*.png(N))
  magick -size 512x768 xc:'rgba(60,45,35,0)' PNG32:$work/base.png
  magick $body[1] -alpha off -resize 512x512! \( $to/dyes/$name.png -alpha off +level 30%,100% \) -compose copy-opacity -composite PNG32:$work/part.png
  magick $work/base.png $work/part.png -geometry +0+0 -compose copy -composite PNG32:$work/base.png
  [[ -n $head ]] && magick $work/base.png \( $head[1] -alpha off -resize 256x256! \) -geometry +0+512 -compose over -composite PNG32:$work/base.png
  [[ -n $hair ]] && magick $work/base.png \( $hair[1] -resize 256x256! \) -geometry +256+512 -compose copy -composite PNG32:$work/base.png
  mv $work/base.png $work/$(printf %03d $n).png
  n=$((n+1))
done
rm $work/part.png
magick montage -background 'rgba(0,0,0,0)' -tile 8x -geometry +0+0 $work/*.png PNG32:$work.png
how=(-define webp:alpha-quality=70 -define webp:exact=true)
magick $work.png -quality 80 $how $to/cast.webp
magick $work.png -resize 50% -quality 78 $how $to/cast-phone.webp
rm -r $work $work.png
