# 74 seconds over Tallinn

A real laser scan of Tallinn's Old Town as a WebGL 2 point cloud, replayed in the order the survey plane measured it. Plain static site: no build step, no libraries. Serve this folder with any static server.

- `cloud.js` loads and draws the points (landing, colour, layers, a soft stir under the pointer, wind)
- `loader.js` is what moves while the first file downloads: the survey plane circles and its laser finds the roofs. Plain 2D canvas, 15 KB, runs before the rest; then it flies the plane along the real route
- `main.js` is the page: camera views, scrolling, labels, pointer
- `data/town-*.bin` are 6 gzipped files of 400,000 points. Any number of them is a complete, coarser town; phones load 3. They are cached for good, so give changed data new file names
- `source/` is how the data was made: `crop.py`, `time.py`, then `build.py`.

If the address changes from tallinn-74-seconds.vercel.app, change `og:url` and `og:image` in `index.html`.

## Credits

Laser data 14.04.2023, sheets 588541, 588542, 589541 and 589542, Republic of Estonia Land and Spatial Development Board, under its [open data licence](https://geoportaal.maaruum.ee/opendata-licence). The credit on the last screen must stay.

Fonts: Grenze Gotisch and Hanken Grotesk, SIL Open Font License.
