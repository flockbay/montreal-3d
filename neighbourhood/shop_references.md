# Five Villeray storefronts

I compared the [2025 commercial occupancy survey](https://donnees.montreal.ca/fr/dataset/locaux-commerciaux) with Montréal’s [food establishment records](https://donnees.montreal.ca/fr/dataset/etablissements-alimentaires) and the photos below. The city records give the status date for each operator. Photo dates describe when the sign was visible. Roof IDs refer to `data/Villeray.gpkg` and locate a building, sometimes an entire row of shops.

## Berto · 7331 avenue Henri-Julien · roof 1211

The city lists Berto as open on 19 May 2026 (133532). [The restaurant](https://www.berto.restaurant/accueil) confirms the address. L’Enchanteur, still in the 2025 survey, changed operators on 7 November 2025.

[Félix Michaud’s photo](https://freight.cargo.site/w/960/i/N3018404584836566728366566426876/Berto_MAJ_FelixMichaud_8300_web.jpg) from [Mise à jour’s 2026 project](https://miseajour.studio/berto) shows **Berto** in thin burgundy cursive on a cream box with rounded corners and a silver rim. A short white bracket projects from orange brick between black-framed windows. The sign faces along the sidewalk. No awning appears on this wall.

## Huis Clos · 7659 rue Saint-Denis · roof 265

The city lists Huis Clos as open on 15 January 2015 (107912). [The operator](https://www.huisclos.ca/) and [the glass lettering](https://commons.wikimedia.org/wiki/File:1_Huit_Clos_Villeray_Montr%C3%A9al_1.jpg) settle the spelling. The commercial survey and photo filename both say Huit.

In the [19 March 2017 street view](https://commons.wikimedia.org/wiki/File:1_Huit_Clos_Villeray_Montr%C3%A9al_111.jpg), **HUIS CLOS** appears in compact warm-white capitals on the window to the right of the door. **QUARTIER VILLERAY** sits below in much smaller type. A small white box with black capitals projects from the left edge. Charcoal brick surrounds the glass. The balcony above has no fabric awning.

## Restaurant Daou · 519 rue Faillon Est · roof 42

The city lists Daou as open on 7 January 1993 (6546). The 2025 survey also lists 521. The [entrance photo](https://commons.wikimedia.org/wiki/File:Daou_Restaurant_Villeray_Montr%C3%A9al_6773.jpg) shows 519 on the mailbox and a continuous sign spanning both window bays.

The [19 March 2017 close-up](https://commons.wikimedia.org/wiki/File:Daou_Restaurant_Villeray_Montr%C3%A9al_6780.jpg) shows **RESTAURANT DAOU** in tall, widely spaced red capitals with narrow pale edges and deep dark sides. The letters stand off a charcoal strip above black window frames. No street-level awning is visible. Draw the name once.

## La Courtepointe · 220 rue Villeray · roof 76

Miss Villeray changed operators on 23 October 2024. The city lists La Courtepointe as open on 27 March 2025 (130777). [The operator](https://www.lacourtepointemtl.com/) confirms 220 rue Villeray.

The [sign detail](https://images.squarespace-cdn.com/content/v1/66c4e492ad8b531ab74f4634/f1ad6f06-67a6-4582-9301-af767ec065f9/DSCF1108.jpg) shows lowercase **…urtepoint…** reading upward, cut through a vermilion panel over honey-coloured wood. The start and end are obscured. Use the operator’s name for the missing letters. The [wide view](https://images.squarespace-cdn.com/content/v1/66c4e492ad8b531ab74f4634/ac36b7da-9ed2-490d-80a9-997f1d7ac82a/Sans+titre-957+copy.jpg) places the sign on a stone pier behind a timber street terrace. Both photos are undated.

## SAQ Jarry–Lajeunesse · placement unresolved

[SAQ](https://www.saq.com/fr/store/23030) gives 553 rue Jarry Est. The 13 June 2025 survey point at 533 rue Jarry Est falls 11.3 m from the nearest 2016 roof. Leave the sign unplaced until the corner geometry can be checked.

The [corner photo](https://commons.wikimedia.org/wiki/File:SAQ_en_temps_de_pand%C3%A9mie_01.jpg) and [side view](https://commons.wikimedia.org/wiki/File:SAQ_en_temps_de_pand%C3%A9mie_02.jpg) from 25 May 2020 show white **SAQ** serif capitals centred on burgundy rectangles on both street faces, plus a square projecting sign. The photographs show the sign style but do not resolve the civic-number discrepancy.

Use these observations for original lettering and simple geometry. The model contains no photographs from these pages.

## Verifying names on one sidewalk

Run `python -m neighbourhood.field_route` with the district interpreter and cached commercial surveys. The private report in `runs/district/field/signs.json` lists 68 records where names differed. Of these, 28 share a word of at least four letters after common terms are removed. An overlap such as Ferlucci may reflect translation. A mismatch can come from a legal name, a second business at the address, a spelling error or a change of operator. Only direct evidence can resolve the sign.

The script groups survey points by street and civic number parity. It ranks sequences up to 250 m by the number with no shared word, then by total count and shorter span. Distance sums straight segments between survey points. The actual walking distance depends on access and the sidewalk. The 15 non-overlapping suggestions cover 44 records. No names from this list enter the public model.

The first check covers about 191 m on the even side of rue Saint-Hubert. Record what you see before comparing with either registry.

| Street number | Range in Frontage |
| --- | --- |
| 7586 | 7582–7586 |
| 7592 | 7592–7596 |
| 7700 | 7700–7708 |
| 7724 | 7722–7724 |

In Frontage 2.3 build 6, choose **Video** and **Storefront sign**. Face the building straight on to look up the address. Check the exact street number. For shared ranges, type the number you saw. Step sideways before recording, then keep the sign centred as you walk by. Aim for one short clip at each storefront. If a sign is gone, record that separately and leave the old name out. Avoid filming through windows. Keep original clips private.

For a second check, reserve 7150, 7184, 7240 and 7354 on the same street. Compare the visible text, position on the wall and mounting style with predictions made before reviewing those clips.
