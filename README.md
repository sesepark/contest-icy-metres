# Icy Metres to the Bus

![This door is 55 icy metres from the bus](first-screen.png)

**[Open the demo](https://sesepark.github.io/contest-icy-metres/)**. It runs in the browser with no install and no login.

It counts the icy metres left between each hillside home and the bus, and shows which of them to heat first.

**Try it:** tap a home → see the gaps → spend 300 metres → break a cable.

The map is Sangdo 4-dong, a hillside neighbourhood in Seoul: 972 homes (residential buildings; a block of flats counts once), their bus stops and the four heated stretches on its side streets.

## What it does

| You want to | Today | Here |
|---|---|---|
| Know who is still stuck | A list of heated metres | Icy metres left between each door and the bus |
| Choose the next 300 metres | Heat the steepest or busiest blocks | Close the gaps that open the most homes per metre |
| Prepare the works | Read addresses off the list | A work list with street, position, metres, cost and homes |
| Handle a cable failure | No list of the homes that depend on that stretch | The homes cut off and the stretch to clear by hand first |

## Same metres, different rules

| Homes opened | As built | Gaps first | Busiest first | Steepest first |
|---|---|---|---|---|
| The 572 m in place, from nothing | 115 | 321 | 269 | 62 |
| 300 m more, from today | | 201 | 172 | 7 |
| 200 made-up hills, 300 m, middle value | | 153 | 109 | 0 |

Gaps first aims at this count, so it should lead. It still lost to busiest first on 3 of the 200 made-up hills. The district may weigh other things too; the city's list does not say why each stretch was chosen. The 572 m are the four stretches as drawn on this map; the list gives them 595 m.

The ice rule is a slope limit of 1:12, with no weather in it, and the counts move with it:

| Ice from a slope of | Icy metres at the first door | Homes with a clear way today |
|---|---|---|
| 6% | 176 | 349 |
| 1:12 (used here) | 55 | 562 |
| 10% | 26 | 653 |

## Files

| File | What is in it |
|---|---|
| `model.js` | Ice rule, routes, gaps, the two comparison rules |
| `map.js` | Draws the neighbourhood |
| `app.js` | The four steps |
| `sangdo.js` | Streets, homes, stops, heights and gap plans, made by `tools/make-sangdo.js` |
| `tools/sangdo-map.json`, `tools/sangdo-heights.json` | The piece of OpenStreetMap and the ground heights it is made from |
| `tools/test.js` | 12 checks, most on street plans small enough to solve by hand |
| `tools/compare.js` | The table above (about a minute) |
| `tools/make-hill.js` | Makes the 200 made-up hills |
| `tools/count-seoul.js` | Counts Seoul's list of heated road stretches |

```
node tools/test.js
node tools/make-sangdo.js
node tools/compare.js
```

## How the heated stretches were placed

Seoul's list gives house numbers, not positions. On these alleys the numbers rise by one about every 5 metres, so "26na-gil 23 to 63" runs from about 115 to 315 metres along the street. For 24 addresses already on the map, this rule was off by 12 metres in the middle case and 55 at worst. Drawn lengths differ from the list by 3 to 18 metres a stretch.

## Another district

It needs the same three kinds of data: streets with homes and bus stops (OpenStreetMap), ground height, and the stretches already heated. The map area, the street names and the position of each heated stretch are written by hand in `tools/make-sangdo.js`, so they have to be entered again.

## Sources

- Streets, homes, bus stops and addresses: © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright), taken 24 December 2026. `sangdo.js` and `tools/sangdo-map.json` are under the same licence
- Ground height: [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/), averaged over 30 metres
- Heated road stretches: Seoul Open Data [OA-22584](https://data.seoul.go.kr/dataList/OA-22584/F/1/datasetView.do), 1 October 2026 edition
- Cost per metre: Jung-gu's 882 million won for 825 metres, [Herald Business](https://biz.heraldcorp.com/article/10929938)
- 1:12 slope: [US Access Board](https://www.access-board.gov/ada/guides/chapter-4-ramps-and-curb-ramps/)
- Pretendard typeface (OFL), Lucide icons (ISC)

Made for the Smart Infrastructure & Urban Innovation Challenge 2027.
