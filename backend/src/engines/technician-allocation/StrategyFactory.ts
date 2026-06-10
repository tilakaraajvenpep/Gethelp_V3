import { IAllocationStrategy } from './interfaces/IAllocationStrategy';
import { NearestTechnicianStrategy } from './strategies/NearestTechnicianStrategy';
import { LowestWorkloadStrategy } from './strategies/LowestWorkloadStrategy';
import { HighestRatedStrategy } from './strategies/HighestRatedStrategy';
import { EmergencyPriorityStrategy } from './strategies/EmergencyPriorityStrategy';
import { BiddingStrategy } from './strategies/BiddingStrategy';
import { AutoAssignStrategy } from './strategies/AutoAssignStrategy';

export class StrategyFactory {
    private static strategies: Map<string, IAllocationStrategy> = new Map();

    /**
     * Resolves the concrete strategy class based on the strategy type.
     */
    static getStrategy(strategyType: 'BIDDING' | 'AUTO_ASSIGN' | 'NEAREST' | 'LOWEST_WORKLOAD' | 'HIGHEST_RATED' | 'EMERGENCY' | string): IAllocationStrategy {
        const type = strategyType.toUpperCase();
        
        if (this.strategies.has(type)) {
            return this.strategies.get(type)!;
        }

        let strategy: IAllocationStrategy;

        switch (type) {
            case 'BIDDING':
                strategy = new BiddingStrategy();
                break;
            case 'AUTO_ASSIGN':
                strategy = new AutoAssignStrategy();
                break;
            case 'NEAREST':
                strategy = new NearestTechnicianStrategy();
                break;
            case 'LOWEST_WORKLOAD':
                strategy = new LowestWorkloadStrategy();
                break;
            case 'HIGHEST_RATED':
                strategy = new HighestRatedStrategy();
                break;
            case 'EMERGENCY':
                strategy = new EmergencyPriorityStrategy();
                break;
            default:
                throw new Error(`Unsupported allocation strategy type: ${strategyType}`);
        }

        this.strategies.set(type, strategy);
        return strategy;
    }
}
