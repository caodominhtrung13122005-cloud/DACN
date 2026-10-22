<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class AdministrativeUnitSeeder extends Seeder
{
    /**
     * Run the database seeds.
     * Seeds canonical administrative units from docs/ERD.md (Đồng Tháp - Xã Mỹ Đức Tây).
     */
    public function run(): void
    {
        DB::table('administrative_units')->updateOrInsert(
            ['code' => 'DT'],
            [
                'name' => 'Tỉnh Đồng Tháp',
                'level' => 'PROVINCE',
                'parent_code' => null,
                'historical_names' => null,
                'centroid_latitude' => 10.4285000,
                'centroid_longitude' => 105.9520000,
            ]
        );

        DB::table('administrative_units')->updateOrInsert(
            ['code' => 'DT_MDT'],
            [
                'name' => 'Xã Mỹ Đức Tây',
                'level' => 'COMMUNE',
                'parent_code' => 'DT',
                'historical_names' => 'Cái Bè, Tiền Giang cũ',
                'centroid_latitude' => 10.4285000,
                'centroid_longitude' => 105.9520000,
            ]
        );
    }
}
