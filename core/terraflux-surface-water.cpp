#include "terraflux/weather/surface_water.hpp"
#include <cmath>
#include <iomanip>
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>

using terraflux::weather::SurfaceWaterConfig;
using terraflux::weather::TransportGrid2D;
using terraflux::weather::advance_surface_water;

int main(int argc, char** argv) {
    try {
        if (argc != 5 || std::string(argv[1]) != "6" || std::string(argv[2]) != "4") {
            throw std::invalid_argument("Expected the 6 x 4 closed floor grid");
        }
        const double east = std::stod(argv[3]);
        const double north = std::stod(argv[4]);
        if (!std::isfinite(east) || !std::isfinite(north)) {
            throw std::invalid_argument("Grid origin must be finite");
        }
        const TransportGrid2D grid{6, 4, east, north, 1, 1, 0, 0};
        const SurfaceWaterConfig config{10, 0.1};
        const auto cells = grid.nx * grid.ny;
        const std::vector<double> elevation(cells, 0), initial(cells, 0), rain(cells, 0.002);
        const std::vector<unsigned char> active(cells, 1);
        const auto result = advance_surface_water(elevation, initial, rain, active, grid, config);

        std::cout << std::setprecision(17) << "{\"depthMetres\":[";
        for (std::size_t i = 0; i < result.depth_m.size(); ++i) {
            if (i) std::cout << ',';
            std::cout << result.depth_m[i];
        }
        std::cout << "],\"initialVolumeM3\":" << result.initial_volume_m3
                  << ",\"rainfallVolumeM3\":" << result.rainfall_volume_m3
                  << ",\"finalVolumeM3\":" << result.final_volume_m3
                  << ",\"balanceErrorM3\":" << result.balance_error_m3 << "}\n";
    } catch (const std::exception& error) {
        std::cerr << error.what() << '\n';
        return 1;
    }
}
