<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class AdministrativeUnitSeeder extends Seeder
{
    /**
     * Run the database seeds.
     * Seeds canonical administrative units per QĐ 19/2025/QĐ-TTg:
     * - Tỉnh Đồng Tháp: mã 82
     * - Xã Mỹ Đức Tây: mã 28405, thuộc Tỉnh Đồng Tháp (parent_code: 82)
     * Idempotent and safely remaps existing profiles.
     */
    public function run(): void
    {
        // 1. Ensure canonical Province exists (QĐ 19/2025/QĐ-TTg: Đồng Tháp = 82)
        DB::table('administrative_units')->updateOrInsert(
            ['code' => '82'],
            [
                'name' => 'Tỉnh Đồng Tháp',
                'level' => 'PROVINCE',
                'parent_code' => null,
                'historical_names' => null,
                'centroid_latitude' => null,
                'centroid_longitude' => null,
            ]
        );

        // 2. Ensure canonical Commune exists (QĐ 19/2025/QĐ-TTg: Mỹ Đức Tây = 28405)
        DB::table('administrative_units')->updateOrInsert(
            ['code' => '28405'],
            [
                'name' => 'Xã Mỹ Đức Tây',
                'level' => 'COMMUNE',
                'parent_code' => '82',
                'historical_names' => 'Cái Bè, Tiền Giang cũ',
                'centroid_latitude' => null,
                'centroid_longitude' => null,
            ]
        );

        // 3. Safe remap from legacy temporary sample codes to official codes
        DB::table('farmer_profiles')
            ->where('commune_code', 'DT_MDT')
            ->update(['commune_code' => '28405']);

        DB::table('buyer_profiles')
            ->where('commune_code', 'DT_MDT')
            ->update(['commune_code' => '28405']);

        DB::table('production_areas')
            ->where('commune_code', 'DT_MDT')
            ->update(['commune_code' => '28405']);

        // 4. Safely clean up legacy sample codes if no references remain
        $farmerUsingLegacy = DB::table('farmer_profiles')->where('commune_code', 'DT_MDT')->count();
        $buyerUsingLegacy = DB::table('buyer_profiles')->where('commune_code', 'DT_MDT')->count();
        $prodUsingLegacy = DB::table('production_areas')->where('commune_code', 'DT_MDT')->count();

        if ($farmerUsingLegacy === 0 && $buyerUsingLegacy === 0 && $prodUsingLegacy === 0) {
            DB::table('administrative_units')->where('code', 'DT_MDT')->delete();
        }

        $communesUnderLegacyProv = DB::table('administrative_units')->where('parent_code', 'DT')->count();
        if ($communesUnderLegacyProv === 0) {
            DB::table('administrative_units')->where('code', 'DT')->delete();
        }
    }
}

