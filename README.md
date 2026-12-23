# LAA-maps-viewer

[![Copr build status](https://copr.fedorainfracloud.org/coprs/jmlich/laa/package/viewer/status_image/last_build.png)](https://copr.fedorainfracloud.org/coprs/jmlich/laa/package/viewer/)

Application for evaluation of navigation competition tasks for purposes of [ppt.laacr.cz](https://ppt.laacr.cz).

![](docs/screenshot.jpg)

The viewer evaluates the logger files (`.igc`) of the crews against the track file (`.json`) from the
[editor](https://github.com/DCGM/LAA-maps-editor), and writes the results as HTML pages.

## Prepare the files

| What | Content |
|---|---|
| Track | the `.json` file from the editor |
| IGC folder | the logger files of all crews |
| Working directory | the crew list `posadky.csv`, and everything the viewer writes |

By default, the viewer looks for `track.json`, `igcFiles`, and `results` in its own folder.

## Open a competition

1. Start the viewer. To continue with the last competition, click **Yes** in **Restore settings**.
2. For another competition, click **File > Settings** (`Ctrl+E`).
3. On the **Environment** tab, choose the **Track**, the **IGC Folder**, and the **Working directory**.
4. On the **Competition** tab, fill in the name, the type, the director, the referee, and the **Date**. The date sets the
   difference between the logger time (UTC) and the local time, so check it.
5. Click **OK**.

To take the crews and the competition details from [ppt.laacr.cz](https://ppt.laacr.cz), get an API key on the **User**
tab, then choose **Online** and the competition on the **Environment** tab. To load changed registrations later, click
**File > Reload registrations** (`F5`).

To add a crew by hand, right-click the crew table and click **Create crew**.

## Evaluate the crews

1. In the crew table, click the **File name** of a crew and choose its logger file. Check the date and the first and the
   last fix: the crews share loggers, so one file can have more flights. A file that cannot be read shows "Cannot read"
   instead of the first fix; a file without fixes has a count of 0. The list fills while the files are read.
2. Check the **Category**, the **Start time**, and the **Speed**. All three change the score.
3. To evaluate all crews, click **Results > Evaluate all** (`Ctrl+R`). It scores every crew again, also a crew with a
   stored score, and shows how many crews are done. To evaluate one crew again, right-click it and click **Recalculate**.

The viewer doesn't count a gate that the crew crossed more than five minutes before the start time.

A crew without a logger file (none assigned, or the file is missing or cannot be read) is evaluated as a flight that
crossed no gate: only its manual values count. A crew with **No** in **Classified** gets no order.

## Check a crew

Click a crew to show its track on the map; the `Up` and `Down` keys select the previous or the next crew.
Double-click a crew to open its details:

| Tab | Content |
|---|---|
| **Crew detail** | names, category, start time, speed (10 km/h or more), and aircraft |
| **Manual values** | what the logger doesn't know (see the next section) |
| **Gates** | the calculated and the measured time, and the points of every gate. **Wrong direction** says when the crew crossed the gate against the track. Select a gate to move the airplane to its crossing; for a gate not crossed, to the nearest point of the log |
| **Speed sections**, **Altitude sections**, **Space sections** | the sections and their penalties; a tab is off when the category has no such section |
| **Polygons** | when the crew was in an area |
| **Circling** | places where the track of the crew crosses itself; turn on **Circling detection** in the settings |
| **Selected positions** | the positions you marked on the map with `Space` |
| **Flight events** | take-off, landing, gates crossed in the opposite direction, flight against the track, and gaps in the log. Information for the referee, it doesn't change the score |
| **Summary** | where the points come from; for the gates: (max points x number of gates) - penalty |

### Enter the manual values

On the **Manual values** tab, enter:

- **Takeoff window**: the measured take-off time.
- **Landing accuracy**: the points for the landings.
- **Markers** and **Photos**: how many are **OK**, **Wrong** (drawn more than 5 mm off), and **False**. Wrong and
  False cost their value in class A only; a drawing 2-5 mm off is neither OK nor Wrong.
- **Circling on the track, opposite direction flight**: how many times. The viewer doesn't count them for you.
- **Other score** and **Other penalty**: points, with a note that says why.

To type the sheets of the other referees for all crews, turn on **Window > Manual values in the crew table** (Ctrl+M). The
crew table then has a column for each kind of marker and photo, and one for the landing points. Click a cell, type
the number, and press `Enter`: the score of the crew changes at once.

### Correct a gate

If the logger is wrong, for example because the signal was lost at the gate:

1. On the **Gates** tab, click the gate.
2. Type the time in **TG measured**, or `Yes` or `No` in **TP calculated** or **SG calculated**, and press `Enter`.
3. Click **Save**.

Gray values are computed. The corrected values stay when you evaluate the crews again. To go back to the computed value,
delete the corrected one and press `Enter`.

## Use the map

- **Map** menu: choose the map. For work without internet, use **Local** (`Ctrl+2`): tiles in `Maps/OSM` next to the program
  or in your home folder.
- **Window > Zoom to track** (`Ctrl+0`): fits the track on the map.
- The position button above the **+** and **-** buttons zooms in and keeps the map centered on the airplane: it stays
  on (highlighted) while you move the position with the arrow keys or pick a gate in a table. Dragging the map or a
  second click turns it off. With no GPS log loaded, it fits the track.
- **Window > Altitude profile** (`Ctrl+A`): shows the altitude of the crew under the map. A gray vertical line with the
  gate name marks each gate crossing (red: crossed only in the opposite direction). Dashed lines show the altitude
  limits the scoring checks: blue minimum, orange maximum, short at a gate, long over an altitude section. Limits more
  than 200 m from the flown altitudes are left out.
- A gap of 10 s or more in the GPS log (no position, e.g. poor signal) is a dark dashed line on the map and a gray band
  with its length in the altitude profile.
- **Window > Clip GPS log**: hides the part of the log earlier than five minutes before the start time. The
  evaluation always uses the clipped log.
- **Ruler**: right-click the map, then drag. Right-click again to turn it off.

## Publish the results

**Evaluate all** writes these files to the working directory:

| File | Content |
|---|---|
| `NAME_results.html` | the results of all categories; `NAME` is the name of the competition. In the Czech version, `NAME_vysledky.html` |
| `CREW_CATEGORY.html` | the details of one crew |
| `results.csv`, `tucek.csv`, `tucek.json`, `tucek-settings.csv` | data for the viewer and the website; don't edit them |

In `NAME` and `CREW`, the characters `/ \ : * ? " < > | # %` become `_`.

To open the results, click **Results > Show results** (`Ctrl+P`).

To send them to the website, click **Results > Upload results** (`Ctrl+X`). The upload first deletes the files of the round
on the server. It also sends the track file and the logger files, so upload after the last crew lands.
An error or **Close** stops the upload before the server reads the results: upload again.

## Problems

- The log is in `viewer.log`: on Linux in `~/.local/share/Brno University of Technology/LAA Maps Viewer/`, on Windows in the
  folder you start the viewer from. Attach it to a bug report.
- If all times are one hour off, check the **Date** in the settings.
- If a crew has no gates, check its **Category** and its logger file.
- **Stored results** warning: the stored photos, markers and landing points of these crews match no crew in the
  list (by pilot ID, or by name for a crew added in the viewer; a pilot in two crews by the category too), usually
  because the crew list changed. Fix the crew list, or enter the values again; the old values stay in
  `results.csv~` until the next save.

## Video tutorials (older version)

* [English](https://www.youtube.com/watch?v=TZaBztunyz8&list=PLiYNqAc3ASPypZ2GrPKNAxaCRBkP3FXtl)
* [Czech](https://www.youtube.com/watch?v=h3TNF4oj7sI&list=PLiYNqAc3ASPzsGdlEkPKGLEHutjCugcvc)

## Translate

Translate with [Transifex](https://explore.transifex.com/dcgm/laa-maps-viewer/) into your language.
