import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.List;

import org.openstreetmap.gui.jmapviewer.OsmTileLoader;
import org.openstreetmap.gui.jmapviewer.Tile;
import org.openstreetmap.josm.data.Preferences;
import org.openstreetmap.josm.data.imagery.vectortile.mapbox.MapboxVectorTileSource;
import org.openstreetmap.josm.data.preferences.JosmBaseDirectories;
import org.openstreetmap.josm.data.preferences.JosmUrls;
import org.openstreetmap.josm.data.projection.ProjectionRegistry;
import org.openstreetmap.josm.data.projection.Projections;
import org.openstreetmap.josm.plugins.mapillary.spi.preferences.MapillaryConfig;
import org.openstreetmap.josm.plugins.mapillary.spi.preferences.MapillaryUrls;
import org.openstreetmap.josm.plugins.mapillary.utils.MapillaryKeys;
import org.openstreetmap.josm.spi.preferences.Config;
import org.openstreetmap.josm.tools.Http1Client;
import org.openstreetmap.josm.tools.HttpClient;

/** Villeray metadata only. Each missing JOSM map tile gets a single load attempt. */
class CoverageTiles {
    public static void main(String[] args) {
        try {
            var dirs = JosmBaseDirectories.getInstance();
            Config.setBaseDirectoriesProvider(dirs);
            Config.setUrlsProvider(JosmUrls.getInstance());
            Config.setPreferencesInstance(new Preferences(dirs));
            HttpClient.setFactory(Http1Client::new);
            ProjectionRegistry.setProjection(Projections.getProjectionByCode("EPSG:3857"));
            MapillaryConfig.setDirectoriesProvider(dirs);
            MapillaryConfig.setUrlsProvider(new MapillaryUrls());
            var source = new MapboxVectorTileSource(MapillaryKeys.MAPILLARY_IMAGES);
            var loader = new OsmTileLoader((tile, ok) -> {});
            Path directory = Path.of(args[0]);
            Files.createDirectories(directory);
            for (String name : List.of("4840-5858","4840-5859","4841-5857","4841-5859","4842-5857","4842-5858")) {
                Path dest = directory.resolve(name + ".pbf");
                if (Files.exists(dest)) continue;
                String[] xy = name.split("-");
                var tile = new Tile(source, Integer.parseInt(xy[0]), Integer.parseInt(xy[1]), 14) {
                    @Override public void loadImage(InputStream in) throws IOException {
                        byte[] data = in.readAllBytes();
                        if (data.length == 0) throw new IOException("Empty coverage");
                        Path temp = directory.resolve(name + ".part");
                        Files.write(temp, data, StandardOpenOption.CREATE_NEW);
                        Files.move(temp, dest);
                    }
                };
                loader.createTileLoaderJob(tile).run();
                if (!Files.isRegularFile(dest)) throw new IOException("Coverage unavailable");
                Thread.sleep(2000);
            }
            System.exit(0);
        } catch (Exception e) {
            System.err.println("Metadata load stopped: " + e.getClass().getSimpleName());
            System.exit(1);
        }
    }
}
