<?php

namespace Database\Seeders;

use App\Support\SouthernVietnamGeo;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class AdministrativeUnitSeeder extends Seeder
{
    /**
     * Run the database seeds.
     * Seeds canonical administrative units for all 8 Southern Vietnam provinces/cities
     * and all 854 commune-level units (communes, wards, special zones) after the 2025 merger
     * per Decision No. 19/2025/QĐ-TTg (effective 01/07/2025):
     * - 75: Tỉnh Đồng Nai (95 đơn vị cấp xã)
     * - 79: Thành phố Hồ Chí Minh (168 đơn vị cấp xã)
     * - 80: Tỉnh Tây Ninh (96 đơn vị cấp xã)
     * - 82: Tỉnh Đồng Tháp (102 đơn vị cấp xã)
     * - 86: Tỉnh Vĩnh Long (124 đơn vị cấp xã)
     * - 91: Tỉnh An Giang (102 đơn vị cấp xã)
     * - 92: Thành phố Cần Thơ (103 đơn vị cấp xã)
     * - 96: Tỉnh Cà Mau (64 đơn vị cấp xã)
     * Total: 8 provinces + 854 communes/wards/special zones.
     *
     * Rules enforced (Task MEKA-GEO-FIX-004):
     * - Does NOT fabricate unverified commune centroids (centroid_latitude & centroid_longitude are null).
     * - Does NOT keep legacy/old provinces or communes in the active catalog.
     * - Strictly preserves existing user & production_area data.
     */
    public function run(): void
    {
        $provinces = SouthernVietnamGeo::getProvinces();
        $communes = SouthernVietnamGeo::getCommunes();

        // 1. Upsert all 8 post-2025 Southern Vietnam Provinces/Cities (centroids kept null unless officially verified)
        $provinceRows = [];
        $validCodes = [];
        foreach ($provinces as $province) {
            [$lat, $lng] = SouthernVietnamGeo::normalizeCentroidPair(
                $province['centroid_latitude'] ?? null,
                $province['centroid_longitude'] ?? null
            );

            $validCodes[] = $province['code'];
            $provinceRows[] = [
                'code' => $province['code'],
                'name' => $province['name'],
                'level' => 'PROVINCE',
                'parent_code' => null,
                'historical_names' => $province['historical_names'] ?? null,
                'centroid_latitude' => $lat,
                'centroid_longitude' => $lng,
            ];
        }

        DB::table('administrative_units')->upsert(
            $provinceRows,
            ['code'],
            ['name', 'level', 'parent_code', 'historical_names', 'centroid_latitude', 'centroid_longitude']
        );

        // 2. Upsert all 854 official 5-digit Communes/Wards/Special Zones in batches
        $communeRows = [];
        foreach ($communes as $commune) {
            [$lat, $lng] = SouthernVietnamGeo::normalizeCentroidPair(
                $commune['centroid_latitude'] ?? null,
                $commune['centroid_longitude'] ?? null
            );

            $validCodes[] = $commune['code'];
            $communeRows[] = [
                'code' => $commune['code'],
                'name' => $commune['name'],
                'level' => 'COMMUNE',
                'parent_code' => $commune['parent_code'],
                'historical_names' => $commune['historical_names'] ?? null,
                'centroid_latitude' => $lat,
                'centroid_longitude' => $lng,
            ];
        }

        foreach (array_chunk($communeRows, 200) as $chunk) {
            DB::table('administrative_units')->upsert(
                $chunk,
                ['code'],
                ['name', 'level', 'parent_code', 'historical_names', 'centroid_latitude', 'centroid_longitude']
            );
        }

        // 3. Safe remap from legacy temporary sample code DT_MDT to official code 28405 (if any exist)
        DB::table('farmer_profiles')
            ->where('commune_code', 'DT_MDT')
            ->update(['commune_code' => '28405']);

        DB::table('buyer_profiles')
            ->where('commune_code', 'DT_MDT')
            ->update(['commune_code' => '28405']);

        DB::table('production_areas')
            ->where('commune_code', 'DT_MDT')
            ->update(['commune_code' => '28405']);

        // 4. Clean up any legacy/old commune or province codes not in the official 854+8 catalog
        //    (only if not referenced by any foreign key to guarantee zero data loss)
        $referencedCodes = collect()
            ->merge(DB::table('farmer_profiles')->pluck('commune_code'))
            ->merge(DB::table('buyer_profiles')->pluck('commune_code'))
            ->merge(DB::table('production_areas')->pluck('commune_code'))
            ->filter()
            ->unique()
            ->values()
            ->all();

        $keepCodes = array_values(array_unique(array_merge($validCodes, $referencedCodes)));

        DB::table('administrative_units')
            ->where('level', 'COMMUNE')
            ->whereNotIn('code', $keepCodes)
            ->delete();

        $referencedParentCodes = DB::table('administrative_units')
            ->where('level', 'COMMUNE')
            ->whereNotNull('parent_code')
            ->pluck('parent_code')
            ->unique()
            ->values()
            ->all();

        $keepProvinceCodes = array_values(array_unique(array_merge($validCodes, $referencedParentCodes)));

        DB::table('administrative_units')
            ->where('level', 'PROVINCE')
            ->whereNotIn('code', $keepProvinceCodes)
            ->delete();
    }
}
