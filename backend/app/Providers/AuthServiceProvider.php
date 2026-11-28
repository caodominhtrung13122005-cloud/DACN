<?php

namespace App\Providers;

// use Illuminate\Support\Facades\Gate;
use App\Models\BuyerDemand;
use App\Models\CropSeason;
use App\Models\FarmingLog;
use App\Models\HarvestListing;
use App\Models\ProcurementAgreement;
use App\Models\ProductionArea;
use App\Models\PurchaseProposal;
use App\Policies\BuyerDemandPolicy;
use App\Policies\CropSeasonPolicy;
use App\Policies\FarmingLogPolicy;
use App\Policies\HarvestListingPolicy;
use App\Policies\ProcurementAgreementPolicy;
use App\Policies\ProductionAreaPolicy;
use App\Policies\PurchaseProposalPolicy;
use Illuminate\Foundation\Support\Providers\AuthServiceProvider as ServiceProvider;

class AuthServiceProvider extends ServiceProvider
{
    /**
     * The model to policy mappings for the application.
     *
     * @var array<class-string, class-string>
     */
    protected $policies = [
        ProductionArea::class => ProductionAreaPolicy::class,
        CropSeason::class => CropSeasonPolicy::class,
        BuyerDemand::class => BuyerDemandPolicy::class,
        HarvestListing::class => HarvestListingPolicy::class,
        FarmingLog::class => FarmingLogPolicy::class,
        PurchaseProposal::class => PurchaseProposalPolicy::class,
        ProcurementAgreement::class => ProcurementAgreementPolicy::class,
    ];

    /**
     * Register any authentication / authorization services.
     */
    public function boot(): void
    {
        $this->registerPolicies();

        //
    }
}
