# Tour Jean-Talon

The tower and the Métro entrance share roof 92 in La Petite-Patrie. The mapped height is 39.96 m. Four front bays each span about 8 m, stepping back some 3 m at a time. A fifth bay is about 13 m wide. The municipal orthophoto in `runs/lidar/district.tif` shows the setbacks from the podium and the shape of the mechanical room. The surface raster has no data here.

- [Images Montréal](https://imtl.org/edifices/Tour_Jean_Talon_Bell.php?id=3536&im=2) identifies the 1977 building by David Boulva Cleve. Its [corner photograph](https://www.imtl.org/image/big/tour_jean_talon_08_r.jpg) shows the projecting glass and the brick fins. A [1977 photograph](https://www.imtl.org/image/big/tour_jean_talon_1977.jpg) shows the front before the sign went up.
- [A view along the street](https://www.imtl.org/image/big/20181004_170621.jpg) shows the vertical divisions on the opposite side. [The tower from farther away](https://www.imtl.org/image/big/tour_jean_talon_2007.jpg) shows the Bell sign and aerial.
- [Métro de Montréal](https://metrodemontreal.com/fr/jtalon-fr/) has a preliminary station plan and a [close view of the 522 entrance](https://metrodemontreal.com/wp-content/uploads/jtal-tour-ext.jpg). The doors sit below a brick lintel just to the right of the Métro sign.

I found no dimensioned elevation or straight view of the rear. Images Montréal counts eleven storeys above ground. The district file estimates twelve. The model follows the nine upper rows of windows in the photos, with a recessed row and the entrance beneath. The podium and mechanical room heights, rear windows and aerial are estimates. The doors mark the station at street level. The underground passage is outside this model.

## Comparing views

From `street/`, these cameras show the corner, Métro doors and end wall.

```sh
AREA=petite-patrie node site-view.mjs ../runs/tour-jean-talon "Tour Jean-Talon" size=760x610 \
  corner=57,52,2,13,14,19,71 metro=0,49,1.67,5,29,5,45 end=92,9,23,12,8,22,48
```

The stepped front and sign beside the four doors line up with the photos. The real shop windows sit deeper under the brick lintel. The model keeps the surveyed ground outline for collisions. The Bell lettering uses the map’s capital letters.
