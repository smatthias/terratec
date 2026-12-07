#include "terraflux/weather/surface_water.hpp"
#include <algorithm>
#include <cmath>
#include <iostream>
#include <stdexcept>
#include <vector>

using terraflux::weather::SurfaceWaterConfig;
using terraflux::weather::TransportGrid2D;
using terraflux::weather::advance_surface_water;

int main() {
    constexpr std::size_t cells = 24;
    const TransportGrid2D grid{6, 4, -3, -2, 1, 1, 0, 0};
    const SurfaceWaterConfig config{10, 0.1};
    const std::vector<double> elevation(cells, 0), initial(cells, 0), rain(cells, 0.002);
    const std::vector<unsigned char> active(cells, 1);
    const auto result = advance_surface_water(elevation, initial, rain, active, grid, config);
    const auto close = [](double actual, double expected) {
        return std::abs(actual - expected) < 1e-12;
    };
    if (result.depth_m.size() != cells ||
        !std::all_of(result.depth_m.begin(), result.depth_m.end(), [&](double depth) { return close(depth, 0.002); }) ||
        !close(result.initial_volume_m3, 0) || !close(result.rainfall_volume_m3, 0.048) ||
        !close(result.final_volume_m3, 0.048) || !close(result.balance_error_m3, 0)) {
        std::cerr << "Closed floor depth or water balance differs from the fixture\n";
        return 1;
    }

    auto masked = active;
    masked.front() = 0;
    try {
        advance_surface_water(elevation, initial, rain, masked, grid, config);
        std::cerr << "Receiver accepted rainfall in an impermeable masked cell\n";
        return 1;
    } catch (const std::invalid_argument&) {
        std::cout << "Closed floor fixture passed: 24 cells at 0.002 m and 0.048 m3 final volume\n";
    }
}
