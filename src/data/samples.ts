export interface SampleDocument {
  id: string;
  title: string;
  category: string;
  readTime: string;
  recommendedFocus: string;
  content: string;
}

export const SAMPLE_DOCUMENTS: ReadonlyArray<SampleDocument> = [
  {
    id: 'iron-air-grid',
    title: 'Multi-Day Iron-Air Storage for Renewable Grids',
    category: 'Technical Brief',
    readTime: '3 min read',
    recommendedFocus: 'Round-trip efficiency trade-offs, capital cost benchmarks, and siting requirements',
    content: `Multi-Day Iron-Air Storage for Utility-Scale Renewable Grids: Field Assessment

Executive Context
As regional electricity grids push variable wind and solar penetration beyond 55 percent of annual generation, short-duration lithium-ion battery banks—typically configured for 2 to 4 hours of discharge—no longer resolve multi-day weather lulls. During winter anticyclones or extended cloud cover, utilities face consecutive 48- to 100-hour deficits where diurnal storage depletes completely. Long-duration energy storage (LDES) technologies aim to close this gap without retaining expensive natural-gas peaker fleets.

Operating Principle and Chemistry
Iron-air batteries operate on reversible oxidation: during discharge, porous iron pellets react with ambient oxygen to form iron hydroxide, releasing electrical energy. During charging, electricity drives the reverse reaction, reducing the iron oxide back to metallic iron and venting oxygen. Because iron, water, and potassium hydroxide electrolyte are abundant non-critical commodities, raw material costs sit near $20 per kilowatt-hour at the cell level—roughly one-tenth the cathode and anode material expense of lithium-iron-phosphate (LFP) packs.

Efficiency Trade-Offs and System Architecture
The primary technical limitation of iron-air chemistry is low round-trip efficiency (RTE), which currently measures between 42 percent and 46 percent in pilot deployments compared to 85 percent to 90 percent for utility LFP installations. Energy losses arise mainly from overpotentials during oxygen evolution on charge and hydrogen side-reactions at the iron electrode. Consequently, iron-air systems are economically unsuited for daily arbitrage or frequency regulation. Instead, grid operators pair them alongside fast-response lithium-ion arrays: lithium handles intra-day solar shifting and sub-second grid stabilization, while iron-air sits charged as a 100-hour seasonal and storm reserve dispatched 15 to 25 times per year.

Pilot Deployment Metrics
Two commercial demonstration sites commissioned across Minnesota and West Virginia—each rated at 10 megawatts and 1,000 megawatt-hours—logged 14 months of continuous grid-connected telemetry. System availability averaged 97.4 percent across seasonal temperature swings from -18°C to 36°C. Auxiliary thermal management consumed 4.1 percent of stored energy during peak winter cold snaps, slightly higher than the 3.0 percent engineering model forecast. Land footprint totaled 4.8 acres per 10 MW block due to lower volumetric energy density, making retired coal plant yards ideal brownfield hosts because high-voltage substation interconnections already exist on site.

Financial Outlook and Deployment Risks
Installed capital costs for first-of-a-kind 100-hour systems are tracking at $28 to $34 per kilowatt-hour of energy capacity, with manufacturing scale-up projected to reach $20 per kilowatt-hour by 2029. However, three operational risks remain unresolved at scale: first, electrolyte carbonate buildup from ambient CO2 requires periodic scrubbing cartridges every 18 months; second, electrode swelling after 350 deep cycles needs longer field validation beyond accelerated laboratory tests; and third, wholesale capacity market rules in several independent system operators still undervalue 100-hour reliability relative to 4-hour capacity accreditation.

Conclusion
Iron-air storage will not displace lithium-ion for daily grid cycling, nor does it need to. By combining abundant raw materials with 100-hour duration on existing brownfield substations, it offers utilities a credible zero-carbon replacement for retiring coal and gas reserves provided capacity markets reform accreditation rules and electrolyte maintenance intervals stay predictable.`,
  },
  {
    id: 'q3-operations',
    title: 'Q3 Regional Operations & Supply Chain Review',
    category: 'Executive Report',
    readTime: '3 min read',
    recommendedFocus: 'Revenue performance, fulfillment bottlenecks, and priority Q4 action items',
    content: `Northstar Medical Supplies — Q3 Regional Operations & Supply Chain Review
Prepared for Executive Leadership | Reporting Period: July 1 – September 30

Financial and Volume Highlights
Regional revenue reached $48.6 million in Q3, representing an 11.4 percent increase year-over-year and exceeding the $46.0 million quarterly plan by 5.6 percent. Order volume grew to 142,800 shipments across 1,180 hospital and outpatient clinic accounts. Gross margin narrowed by 90 basis points to 34.2 percent, primarily driven by expedited air-freight surcharges incurred during August port congestion in Savannah and Rotterdam. Operating expenses remained 2.1 percent below budget due to delayed hiring in the Midwest distribution division.

Fulfillment Performance and Bottlenecks
On-time, in-full (OTIF) delivery fell from 96.8 percent in Q2 to 92.3 percent in Q3, missing the internal 95.0 percent service-level target. Root-cause audits across four regional hubs traced 68 percent of late orders to two issues:
1. Cold-chain diagnostic kits experienced a 6-day customs clearance delay when a European supplier updated packaging documentation without notifying our brokerage team in advance.
2. Pick-and-pack throughput at the Columbus warehouse dropped 14 percent during the final three weeks of August after a warehouse management software patch altered batch-picking wave logic for high-SKU clinic orders.

Inventory Health and Working Capital
Total inventory value rose to $29.4 million, up 18 percent quarter-over-quarter, pushing days inventory outstanding from 44 days to 52 days. Roughly $4.1 million of that increase consists of safety-stock buffers purchased ahead of the autumn respiratory testing season. However, $1.7 million in slow-moving surgical consumables is now within 120 days of sterility expiration and requires immediate hospital-network redistribution or promotional discounting before November 15 to avoid write-offs.

Customer Retention and Account Feedback
Net account retention held steady at 98.1 percent, though three multi-hospital purchasing groups flagged billing discrepancies tied to partial backorder shipments. Support ticket volume related to order tracking rose 27 percent in September because automated shipment-split notifications were not triggering when orders divided across two fulfillment centers.

Priority Q4 Action Plan
- Restore Columbus pick-and-pack throughput by rolling back the wave-logic configuration and completing floor-staff retraining by October 14 (Owner: VP of Fulfillment).
- Establish dual-port ocean routing and pre-clearance document audits for all top-15 European cold-chain vendors before October 31 to cut expedited air-freight spend by at least $420,000 in Q4 (Owner: Director of Global Logistics).
- Launch a targeted hospital-group redistribution campaign for the $1.7 million aging surgical inventory prior to November 15 (Owner: Commercial Operations).
- Deploy automated split-shipment email and EDI notifications by October 25 to reduce tracking support volume and resolve billing reconciliation friction (Owner: Enterprise Systems).`,
  },
  {
    id: 'urban-corridors',
    title: 'Reclaiming Urban Corridors: Lessons from Transit-First Cities',
    category: 'Policy Analysis',
    readTime: '3 min read',
    recommendedFocus: 'Commuter mode shift outcomes, retail impacts, and implementation lessons',
    content: `Reclaiming Urban Corridors: What Five Years of Transit-First Street Redesigns Actually Delivered

The Debate Around Street Space
For more than half a century, metropolitan transportation departments judged street performance almost exclusively by private vehicle throughput at peak commute hours. Over the past five years, however, mid-sized and large cities—including Paris, Seville, Pontevedra, Minneapolis, and Auckland—have systematically reallocated curb lanes and arterial corridors toward dedicated bus rapid transit, protected cycling networks, and wider pedestrian plazas. Nearly every proposal initially sparked fierce opposition from local merchant associations and suburban commuters who feared gridlock and collapsing retail sales. Five years of longitudinal municipal data now allow a grounded assessment of what actually occurred.

Measured Mobility and Safety Outcomes
Across twelve audited corridor redesigns spanning 84 kilometers of arterial roadway, total person-throughput increased by an average of 29 percent during morning and evening peaks, even as private car volumes fell by 18 percent to 31 percent. Dedicated bus lanes paired with transit signal priority cut average bus travel times by 22 percent and reduced schedule variability—the single largest driver of rider frustration—by nearly half. Traffic safety improvements proved even more dramatic: corridors that narrowed vehicle lanes from 3.5 meters to 3.0 meters and installed physical curb protection recorded a 47 percent drop in severe injuries and fatalities involving pedestrians and cyclists within 24 months.

Commercial Foot Traffic and Retail Vitality
Contrary to early predictions from storefront owners, merchant revenue along redesigned corridors outperformed citywide retail benchmarks in nine of the twelve districts studied. Card-transaction datasets and pedestrian counters showed that while individual car-borne shoppers spent slightly more per single visit, pedestrians and transit riders visited corridors twice as frequently, generating 14 percent to 21 percent higher cumulative monthly spending on groceries, dining, and neighborhood services. Storefront vacancy rates fell by an average of 3.4 percentage points three years post-completion. The three underperforming corridors shared a clear pattern: construction dragged past 18 months without phased staging, and cities failed to preserve dedicated morning commercial loading bays for delivery vans.

Implementation Lessons for Municipal Planners
Cities that achieved durable public support relied on three consistent operational practices. First, they launched low-cost, reversible pilot installations using paint, modular planters, and precast curbs for 90 to 180 days, publishing real-time bus speed and foot-traffic dashboards before pouring permanent concrete. Second, they co-designed commercial delivery windows and accessible drop-off zones directly with neighborhood grocers, couriers, and disability advocates rather than treating curb access as an afterthought. Third, they synchronized corridor redesigns with immediate transit frequency increases—adding 15 percent to 20 percent more peak bus departures on day one—so drivers experienced a visibly faster alternative rather than simply losing a traffic lane.

Outlook
The empirical record reframes street reallocation from an ideological clash into an urban productivity strategy. Cities that pair physical street design with reliable transit frequency and practical freight loading rules gain safer neighborhoods, higher corridor capacity, and more resilient local commerce.`,
  },
];
