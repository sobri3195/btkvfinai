import { PageHeader, Card, Badge } from '../components/ui.jsx';

const LIVE = { tone: 'green', label: 'Working in prototype' };
const PART = { tone: 'teal', label: 'Partially demonstrated' };
const PLAN = { tone: 'muted', label: 'Planned — not built' };

const GROUPS = [
  {
    title: 'MVP (this prototype)',
    items: [
      ['CABG SmartCost', 'Cost prediction for coronary artery bypass grafting', LIVE, 'smartcost'],
      ['CardioClaim AI / MedClaim AI', 'Claim completeness, coding consistency, reimbursement gap', LIVE, 'claims'],
      ['CardioICU Finance', 'ICU, ventilator and post-operative cost forecast', LIVE, 'icu'],
      ['MedSupply Finance (invoice financing demo)', 'PO/GR/invoice verification and partner financing workflow', LIVE, 'supply'],
    ],
  },
  {
    title: 'Pilot phase',
    items: [
      ['BTKV-FinAI Core', 'Integration of clinical, financial and procurement data (HL7 FHIR / SATUSEHAT)', PART, 'episodes'],
      ['CardioFraud AI / HealthGuard AI', 'Anomaly & duplicate detection with human review', PART, 'claims'],
      ['MedPredict Finance', 'Machine-learning cost models trained on real data', PLAN],
      ['DischargePay', 'Digital financial administration at discharge', PLAN],
    ],
  },
  {
    title: 'Commercial expansion',
    items: [
      ['AortaFund', 'FET, Bentall, TEVAR, EVAR, arch replacement cost planning', PLAN],
      ['ValvePay', 'Valve prosthesis procurement & cost planning', PLAN],
      ['VascuFinance', 'Peripheral bypass, endovascular, vascular access', PLAN],
      ['ThoraxPay', 'VATS, lobectomy, pneumonectomy, mediastinal surgery', PLAN],
      ['StentChain Finance', 'Stent-graft & endovascular device inventory and financing', PLAN],
      ['CardioSupply AI', 'Predictive inventory & procurement', PLAN],
      ['ECMO-Fund', 'ECMO resource planning and cost analysis', PLAN],
      ['CardioValue AI', 'Cost-effectiveness, budget impact, value-based care', PLAN],
    ],
  },
  {
    title: 'Long-term (requires licensed partners)',
    items: [
      ['CardioFund AI', 'Cost prediction connected to licensed financing', PLAN],
      ['SurgiPay', 'Payment integration via licensed payment providers', PLAN],
      ['HeartBridge', 'Matching patients with guarantors, social programmes and philanthropy', PLAN],
      ['Pediatric HeartFund', 'Congenital heart surgery assistance, child-protection first', PLAN],
      ['MicroHealth Protect', 'Micro-insurance through licensed insurers', PLAN],
      ['CareCredit AI', 'Transparent, non-discriminatory financing navigation', PLAN],
      ['DoctorPay', 'Medical service fee administration', PLAN],
    ],
  },
];

export default function Modules() {
  return (
    <>
      <PageHeader tag="Product ecosystem" title="Module roadmap" subtitle="22 modules, prioritised so the MVP stays small and testable" />
      <div className="modules">
        {GROUPS.map((g) => (
          <Card key={g.title} title={g.title}>
            <ul className="module-list">
              {g.items.map(([name, desc, st, route]) => (
                <li key={name}>
                  <div>
                    <b>{route ? <a href={`#/app/${route}`}>{name}</a> : name}</b>
                    <div className="small muted">{desc}</div>
                  </div>
                  <Badge tone={st.tone}>{st.label}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </>
  );
}
