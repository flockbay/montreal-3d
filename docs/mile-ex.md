# O Mile-Ex, 6650 and 6666 rue Saint-Urbain

The La Petite-Patrie district file puts the two wings on roof 15, with a recorded height of 20.99 m. The Saint-Urbain façades measure 68.85 m and 46.16 m along its outline. The gap is about 7.2 m wide. [The owner's leasing page](https://omileex.com/fr/espaces) confirms five floors in each building. Its ground-floor plan links returned 404 on 27 December 2026.

## Views used

- [Lemay’s Saint-Zotique corner photo](https://lemay.com/app/uploads/2019/08/o-mile-ex-lemay-architecture-asd.jpg) shows the silver mullions and continuous glass around the corner. [The owner’s street view](https://omileex.com/images/6666_oMileEx.jpg) shows the entrances and the four numbered doors at 6666.
- [Lemay’s passage photo](https://lemay.com/app/uploads/2019/08/o-mile-ex-lemay-architecture-asd-11.jpg) shows a four-storey red link and open ground beneath. [The courtyard elevation](https://lemay.com/app/uploads/2019/08/o-mile-ex-lemay-architecture-asd-10.jpg) gives the lengths of the red bands relative to the width of the wall.
- [Agora Montréal](https://forum.agoramtl.com/t/o-mile-ex-5-5-etages-2018/2089) publishes a section drawing and photos from 22 May 2021. The photos show the loading bays along the back of 6650 and the offset stripes around the courtyard. The section shows a proposed scheme, so the built photos take precedence.
- [The owner’s aerial drawing](https://omileex.com/images/APropos_Carrousel_oMileEx-2.jpg) shows the flat roofs. No complete straight-on photograph turned up for the short south wall or the far west end of 6666. The windows on those walls, the roof equipment, the bridge clearance and the entrance positions are estimates.

## Checking the shape

The street corner, courtyard and passage can be compared with the photos from these angles. The cameras use local metres and a vertical field of view in degrees.

```sh
cd street
AREA=petite-patrie node site-view.mjs ../runs/mile-ex "O Mile-Ex" size=880x540 \
  corner=63,47,3,48,33,8,76 doors=40,47,2,13,36,4,42 \
  rear=-65,-54,4,4,-21,9,44 link=2,14,1.65,2,-1,7,56
```

The glass turns the Saint-Zotique corner on each storey. The model has the four numbered doors at 6666 and the open passage to the court. The loading platform and the landscaping by the passage are simplified. The courtyard stripes stop at the jogs in the municipal outline, which breaks up the red bands more than in the photos.
