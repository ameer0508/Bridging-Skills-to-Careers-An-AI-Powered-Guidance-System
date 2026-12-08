import { RequirementImportance } from '../models/CareerRequirement.js';
import { CAREER_DOMAIN_CATALOGUE } from './careerDomainCatalogue.js';

export interface TaxonomyRequirement {
  skill: string;
  importance: RequirementImportance;
  weight: number; // 1-5
}

export interface TaxonomyCareer {
  title: string;
  category: string;
  domain: string;
  description: string;
  experienceLevel?: string;
  specializations?: string[];
  roadmapCategories?: string[];
  requirements: TaxonomyRequirement[];
  // Titles of adjacent careers with a hand-assigned similarity (0-100)
  similar: Array<{ title: string; score: number }>;
  /** Where the requirements come from, when it is more than SkillBridge's own editorial choice (E1). */
  source?: { kind: 'onet'; code: string; title: string };
}

const req = (
  skill: string,
  importance: RequirementImportance = 'required',
  weight = 4
): TaxonomyRequirement => ({ skill, importance, weight });

/**
 * Curated career taxonomy used for deterministic matching.
 * Requirements are an editorial baseline of commonly expected skills per role;
 * they are not derived from live labour-market statistics.
 */
export const CAREER_TAXONOMY: TaxonomyCareer[] = [
  {
    title: 'Software Engineer',
    category: 'Engineering',
    domain: 'Software Engineering',
    description: 'Designs, builds and maintains software systems across the stack.',
    requirements: [
      req('Data Structures and Algorithms', 'required', 5),
      req('Git', 'required', 4),
      req('JavaScript', 'preferred', 4),
      req('Python', 'preferred', 4),
      req('SQL', 'required', 3),
      req('REST APIs', 'preferred', 3),
      req('Testing', 'supporting', 3),
      req('Problem Solving', 'supporting', 3)
    ],
    similar: [
      { title: 'Backend Engineer', score: 80 },
      { title: 'Full Stack Developer', score: 80 },
      { title: 'Frontend Engineer', score: 70 }
    ]
  },
  {
    title: 'Frontend Engineer',
    category: 'Engineering',
    domain: 'Software Engineering',
    description: 'Builds accessible, performant user interfaces for the web.',
    requirements: [
      req('JavaScript', 'required', 5),
      req('HTML', 'required', 4),
      req('CSS', 'required', 4),
      req('React', 'required', 5),
      req('TypeScript', 'preferred', 4),
      req('Git', 'preferred', 3),
      req('REST APIs', 'supporting', 3),
      req('Testing', 'supporting', 2)
    ],
    similar: [
      { title: 'Full Stack Developer', score: 80 },
      { title: 'Software Engineer', score: 70 },
      { title: 'UI/UX Designer', score: 50 }
    ]
  },
  {
    title: 'Backend Engineer',
    category: 'Engineering',
    domain: 'Software Engineering',
    description: 'Builds server-side services, data stores and APIs.',
    requirements: [
      req('Node.js', 'preferred', 4),
      req('Python', 'preferred', 4),
      req('Java', 'supporting', 3),
      req('SQL', 'required', 5),
      req('REST APIs', 'required', 5),
      req('Git', 'required', 3),
      req('Docker', 'preferred', 3),
      req('MongoDB', 'supporting', 3)
    ],
    similar: [
      { title: 'Software Engineer', score: 80 },
      { title: 'Full Stack Developer', score: 75 },
      { title: 'DevOps Engineer', score: 55 }
    ]
  },
  {
    title: 'Full Stack Developer',
    category: 'Engineering',
    domain: 'Software Engineering',
    description: 'Delivers features end to end across client, server and database.',
    requirements: [
      req('JavaScript', 'required', 5),
      req('React', 'required', 4),
      req('Node.js', 'required', 4),
      req('SQL', 'preferred', 3),
      req('MongoDB', 'preferred', 3),
      req('REST APIs', 'required', 4),
      req('HTML', 'preferred', 3),
      req('CSS', 'preferred', 3),
      req('Git', 'required', 3),
      req('TypeScript', 'supporting', 3)
    ],
    similar: [
      { title: 'Frontend Engineer', score: 80 },
      { title: 'Backend Engineer', score: 75 },
      { title: 'Software Engineer', score: 80 }
    ]
  },
  {
    title: 'Data Analyst',
    category: 'Data',
    domain: 'Data & Analytics',
    description: 'Turns raw data into reports, dashboards and decisions.',
    requirements: [
      req('SQL', 'required', 5),
      req('Excel', 'required', 4),
      req('Python', 'preferred', 4),
      req('Data Visualization', 'required', 4),
      req('Statistics', 'required', 4),
      req('Tableau', 'preferred', 3),
      req('Power BI', 'preferred', 3),
      req('Communication', 'supporting', 3)
    ],
    similar: [
      { title: 'Data Scientist', score: 70 },
      { title: 'Business Analyst', score: 65 }
    ]
  },
  {
    title: 'Data Scientist',
    category: 'Data',
    domain: 'Data & Analytics',
    description: 'Builds statistical and machine-learning models to answer business questions.',
    requirements: [
      req('Python', 'required', 5),
      req('SQL', 'required', 4),
      req('Machine Learning', 'required', 5),
      req('Statistics', 'required', 5),
      req('Pandas', 'preferred', 4),
      req('NumPy', 'preferred', 3),
      req('scikit-learn', 'preferred', 4),
      req('Data Visualization', 'supporting', 3)
    ],
    similar: [
      { title: 'Machine Learning Engineer', score: 80 },
      { title: 'Data Analyst', score: 70 }
    ]
  },
  {
    title: 'Machine Learning Engineer',
    category: 'AI / ML',
    domain: 'Artificial Intelligence',
    description: 'Trains, evaluates and ships machine-learning models to production.',
    requirements: [
      req('Python', 'required', 5),
      req('Machine Learning', 'required', 5),
      req('Deep Learning', 'required', 4),
      req('PyTorch', 'preferred', 4),
      req('TensorFlow', 'preferred', 4),
      req('SQL', 'supporting', 3),
      req('Docker', 'preferred', 3),
      req('Git', 'required', 3)
    ],
    similar: [
      { title: 'Data Scientist', score: 80 },
      { title: 'Backend Engineer', score: 50 }
    ]
  },
  {
    title: 'DevOps Engineer',
    category: 'Infrastructure',
    domain: 'Cloud & DevOps',
    description: 'Automates build, release and infrastructure operations.',
    requirements: [
      req('Linux', 'required', 5),
      req('Docker', 'required', 5),
      req('Kubernetes', 'preferred', 4),
      req('CI/CD', 'required', 5),
      req('AWS', 'preferred', 4),
      req('Terraform', 'preferred', 3),
      req('Git', 'required', 3),
      req('Python', 'supporting', 3)
    ],
    similar: [
      { title: 'Cloud Engineer', score: 85 },
      { title: 'Backend Engineer', score: 55 }
    ]
  },
  {
    title: 'Cloud Engineer',
    category: 'Infrastructure',
    domain: 'Cloud & DevOps',
    description: 'Designs and operates workloads on public cloud platforms.',
    requirements: [
      req('AWS', 'required', 5),
      req('Linux', 'required', 4),
      req('Docker', 'preferred', 4),
      req('Kubernetes', 'preferred', 4),
      req('Terraform', 'preferred', 4),
      req('Networking', 'required', 4),
      req('Azure', 'supporting', 3),
      req('Python', 'supporting', 3)
    ],
    similar: [
      { title: 'DevOps Engineer', score: 85 },
      { title: 'Cybersecurity Analyst', score: 45 }
    ]
  },
  {
    title: 'Mobile App Developer',
    category: 'Engineering',
    domain: 'Software Engineering',
    description: 'Builds native and cross-platform mobile applications.',
    requirements: [
      req('React Native', 'preferred', 4),
      req('Flutter', 'preferred', 4),
      req('Kotlin', 'preferred', 4),
      req('Swift', 'preferred', 4),
      req('JavaScript', 'supporting', 3),
      req('REST APIs', 'required', 4),
      req('Git', 'required', 3)
    ],
    similar: [
      { title: 'Frontend Engineer', score: 65 },
      { title: 'Full Stack Developer', score: 60 }
    ]
  },
  {
    title: 'Cybersecurity Analyst',
    category: 'Security',
    domain: 'Cybersecurity',
    description: 'Monitors, assesses and hardens systems against security threats.',
    requirements: [
      req('Networking', 'required', 5),
      req('Linux', 'required', 4),
      req('Network Security', 'required', 5),
      req('Python', 'preferred', 3),
      req('Penetration Testing', 'preferred', 4),
      req('SIEM', 'preferred', 3),
      req('Cryptography', 'supporting', 3)
    ],
    similar: [
      { title: 'Cloud Engineer', score: 45 },
      { title: 'DevOps Engineer', score: 40 }
    ]
  },
  {
    title: 'UI/UX Designer',
    category: 'Design',
    domain: 'Design',
    description: 'Researches, designs and prototypes user experiences.',
    requirements: [
      req('Figma', 'required', 5),
      req('User Research', 'required', 4),
      req('Wireframing', 'required', 4),
      req('Prototyping', 'required', 4),
      req('HTML', 'supporting', 2),
      req('CSS', 'supporting', 2),
      req('Communication', 'preferred', 3)
    ],
    similar: [
      { title: 'Frontend Engineer', score: 50 },
      { title: 'Product Manager', score: 45 }
    ]
  },
  {
    title: 'Business Analyst',
    category: 'Business',
    domain: 'Business & Management',
    description: 'Translates business needs into requirements and measurable outcomes.',
    requirements: [
      req('Excel', 'required', 4),
      req('SQL', 'preferred', 4),
      req('Requirements Analysis', 'required', 5),
      req('Data Visualization', 'preferred', 3),
      req('Communication', 'required', 4),
      req('Agile', 'preferred', 3),
      req('Power BI', 'supporting', 3)
    ],
    similar: [
      { title: 'Data Analyst', score: 65 },
      { title: 'Product Manager', score: 60 }
    ]
  },
  {
    title: 'Product Manager',
    category: 'Product',
    domain: 'Business & Management',
    description: 'Owns product direction, prioritisation and delivery outcomes.',
    requirements: [
      req('Product Strategy', 'required', 5),
      req('Agile', 'required', 4),
      req('User Research', 'preferred', 4),
      req('Communication', 'required', 4),
      req('Leadership', 'preferred', 4),
      req('SQL', 'supporting', 2),
      req('Data Visualization', 'supporting', 2)
    ],
    similar: [
      { title: 'Business Analyst', score: 60 },
      { title: 'UI/UX Designer', score: 45 }
    ]
  },

  // E1: six careers whose requirements are informed by the O*NET 31.0 Database (CC BY 4.0). The
  // catalogue keeps each requirement's basis and the attribution; see docs/E1_CAREER_DOMAINS.md.
  // The fourteen careers above are unchanged, so their scores do not move.
  ...CAREER_DOMAIN_CATALOGUE.map(c => ({
    title: c.title,
    category: c.category,
    domain: c.domain,
    description: c.description,
    requirements: c.requirements.map(r => req(r.skill, r.importance, r.weight)),
    similar: c.similar,
    source: { kind: 'onet' as const, code: c.onet.code, title: c.onet.title }
  })),

  // Expanded curated catalogue across AI, Cloud/DevOps, SRE, BI, Networking, DBA, IoT, Blockchain, Research, Support, Enterprise Architecture & Graduate roles
  {
    title: 'AI Engineer',
    category: 'AI & Machine Learning',
    domain: 'Data Science & Analytics',
    experienceLevel: 'All Levels',
    specializations: ['Applied Generative AI', 'LLM Systems', 'MLOps'],
    roadmapCategories: ['AI Engineering', 'Deep Learning', 'Backend & Deployment'],
    description: 'Designs, integrates and deploys production AI, LLM and deep learning applications.',
    requirements: [
      req('Python', 'required', 5),
      req('Machine Learning', 'required', 5),
      req('Deep Learning', 'required', 4),
      req('PyTorch', 'preferred', 4),
      req('TensorFlow', 'preferred', 3),
      req('REST APIs', 'required', 4),
      req('Docker', 'preferred', 3),
      req('Git', 'required', 3)
    ],
    similar: [
      { title: 'Machine Learning Engineer', score: 90 },
      { title: 'Data Scientist', score: 75 },
      { title: 'Backend Engineer', score: 55 }
    ]
  },
  {
    title: 'Cloud DevOps Engineer',
    category: 'Cloud & Infrastructure',
    domain: 'Cloud & DevOps Engineering',
    experienceLevel: 'All Levels',
    specializations: ['Container Orchestration', 'Infrastructure as Code', 'Observability'],
    roadmapCategories: ['Containers & Kubernetes', 'Cloud Infrastructure', 'CI/CD & Monitoring'],
    description: 'Automates cloud infrastructure, CI/CD delivery pipelines, container orchestration and observability.',
    requirements: [
      req('Docker', 'required', 5),
      req('Kubernetes', 'required', 5),
      req('AWS', 'required', 5),
      req('Linux', 'required', 4),
      req('CI/CD', 'required', 4),
      req('Terraform', 'preferred', 4),
      req('Python', 'preferred', 3),
      req('Git', 'required', 3),
      req('Bash', 'preferred', 3),
      req('Prometheus', 'supporting', 3)
    ],
    similar: [
      { title: 'DevOps Engineer', score: 92 },
      { title: 'Cloud Engineer', score: 88 },
      { title: 'Site Reliability Engineer', score: 85 }
    ]
  },
  {
    title: 'Site Reliability Engineer',
    category: 'Cloud & Infrastructure',
    domain: 'Cloud & DevOps Engineering',
    experienceLevel: 'Mid-Level',
    specializations: ['Reliability & SLOs', 'Incident Response', 'Distributed Systems'],
    roadmapCategories: ['Observability', 'Kubernetes & Automation', 'Linux Systems'],
    description: 'Ensures high availability, latency SLOs, automated incident mitigation and resilient production infrastructure.',
    requirements: [
      req('Site Reliability Engineering', 'required', 5),
      req('Linux', 'required', 5),
      req('Kubernetes', 'required', 4),
      req('Prometheus', 'required', 4),
      req('Grafana', 'preferred', 3),
      req('Python', 'preferred', 4),
      req('AWS', 'preferred', 4),
      req('Docker', 'required', 4)
    ],
    similar: [
      { title: 'Cloud DevOps Engineer', score: 85 },
      { title: 'DevOps Engineer', score: 82 },
      { title: 'Cloud Engineer', score: 75 }
    ]
  },
  {
    title: 'Analytics Engineer',
    category: 'Data',
    domain: 'Data Science & Analytics',
    experienceLevel: 'All Levels',
    specializations: ['Data Modeling', 'Analytics Engineering', 'BI Pipelines'],
    roadmapCategories: ['SQL & Modeling', 'Data Pipelines', 'BI & Governance'],
    description: 'Transforms raw warehouse data into tested, documented analytics models for downstream BI and ML.',
    requirements: [
      req('SQL', 'required', 5),
      req('Python', 'preferred', 4),
      req('Data Modeling', 'required', 5),
      req('Git', 'required', 3),
      req('PostgreSQL', 'preferred', 4),
      req('Data Visualization', 'supporting', 3)
    ],
    similar: [
      { title: 'Data Engineer', score: 85 },
      { title: 'Data Analyst', score: 80 },
      { title: 'Business Intelligence Analyst', score: 78 }
    ]
  },
  {
    title: 'Business Intelligence Analyst',
    category: 'Data',
    domain: 'Data Science & Analytics',
    experienceLevel: 'Entry-Level / Graduate',
    specializations: ['Executive Dashboards', 'KPI Modeling', 'Self-Service BI'],
    roadmapCategories: ['Power BI & Dashboards', 'SQL Analytics', 'Data Storytelling'],
    description: 'Builds interactive dashboards, semantic KPI layers and reporting workflows for business decision-making.',
    requirements: [
      req('Power BI', 'required', 5),
      req('SQL', 'required', 5),
      req('Data Modeling', 'required', 4),
      req('ETL', 'preferred', 3),
      req('Data Visualization', 'required', 4),
      req('Excel', 'required', 4),
      req('Communication', 'preferred', 3)
    ],
    similar: [
      { title: 'Data Analyst', score: 88 },
      { title: 'Business Analyst', score: 78 },
      { title: 'Analytics Engineer', score: 78 }
    ]
  },
  {
    title: 'Cloud Solutions Architect',
    category: 'Cloud & Infrastructure',
    domain: 'Cloud & DevOps Engineering',
    experienceLevel: 'Senior / Lead',
    specializations: ['Multi-Region Cloud', 'Security Architecture', 'Cost Optimization'],
    roadmapCategories: ['Cloud Architecture', 'Networking & IAM', 'Enterprise Scalability'],
    description: 'Designs scalable, fault-tolerant and cost-effective cloud architectures aligned with business constraints.',
    requirements: [
      req('AWS', 'required', 5),
      req('Enterprise Architecture', 'required', 4),
      req('Docker', 'preferred', 4),
      req('Kubernetes', 'preferred', 4),
      req('Terraform', 'preferred', 4),
      req('Networking', 'required', 4),
      req('Network Security', 'preferred', 3)
    ],
    similar: [
      { title: 'Cloud Engineer', score: 85 },
      { title: 'Enterprise Architect', score: 82 },
      { title: 'Cloud DevOps Engineer', score: 78 }
    ]
  },
  {
    title: 'Network Engineer',
    category: 'Infrastructure',
    domain: 'Cloud & DevOps Engineering',
    experienceLevel: 'All Levels',
    specializations: ['Cloud Networking', 'Routing & Switching', 'Zero Trust'],
    roadmapCategories: ['TCP/IP & Routing', 'Linux Networking', 'Network Security'],
    description: 'Designs, configures and troubleshoots enterprise networks, VPNs, firewalls and cloud VPC topologies.',
    requirements: [
      req('Networking', 'required', 5),
      req('Linux', 'required', 4),
      req('Network Security', 'preferred', 4),
      req('AWS', 'preferred', 3),
      req('Bash', 'supporting', 3),
      req('Problem Solving', 'preferred', 3)
    ],
    similar: [
      { title: 'Cybersecurity Analyst', score: 70 },
      { title: 'Cloud Engineer', score: 65 },
      { title: 'Technical Support Engineer', score: 60 }
    ]
  },
  {
    title: 'Database Administrator',
    category: 'Data',
    domain: 'Data Science & Analytics',
    experienceLevel: 'All Levels',
    specializations: ['Relational Tuning', 'High Availability', 'Backup & Recovery'],
    roadmapCategories: ['SQL & Indexing', 'PostgreSQL / MongoDB Internals', 'Backup & Security'],
    description: 'Administers, tunes, secures and scales relational and NoSQL database clusters in production.',
    requirements: [
      req('SQL', 'required', 5),
      req('PostgreSQL', 'required', 5),
      req('MongoDB', 'preferred', 4),
      req('Linux', 'preferred', 4),
      req('Data Modeling', 'preferred', 3),
      req('Bash', 'supporting', 3)
    ],
    similar: [
      { title: 'Data Engineer', score: 72 },
      { title: 'Backend Engineer', score: 65 },
      { title: 'Site Reliability Engineer', score: 60 }
    ]
  },
  {
    title: 'Security Engineer',
    category: 'Security',
    domain: 'Cybersecurity',
    experienceLevel: 'Mid-Level',
    specializations: ['Application Security', 'Cloud Security', 'Threat Detection'],
    roadmapCategories: ['AppSec & Threat Modeling', 'Cloud IAM & Hardening', 'Secure Automation'],
    description: 'Hardens applications, cloud environments and CI/CD pipelines against vulnerabilities and active threats.',
    requirements: [
      req('Network Security', 'required', 5),
      req('Linux', 'required', 4),
      req('Networking', 'required', 4),
      req('Python', 'preferred', 4),
      req('AWS', 'preferred', 4),
      req('Docker', 'supporting', 3)
    ],
    similar: [
      { title: 'Cybersecurity Analyst', score: 88 },
      { title: 'Network Engineer', score: 70 },
      { title: 'Cloud DevOps Engineer', score: 65 }
    ]
  },
  {
    title: 'IoT Solutions Engineer',
    category: 'Embedded & Hardware',
    domain: 'Embedded & Hardware Systems',
    experienceLevel: 'All Levels',
    specializations: ['Edge Telemetry', 'Embedded Firmware', 'Cloud Ingestion'],
    roadmapCategories: ['Embedded & Sensors', 'Networking & MQTT', 'Cloud Data Ingestion'],
    description: 'Connects embedded devices, edge gateways and cloud telemetry pipelines into end-to-end IoT systems.',
    requirements: [
      req('IoT', 'required', 5),
      req('Embedded Systems', 'required', 5),
      req('Python', 'preferred', 4),
      req('Linux', 'preferred', 4),
      req('Networking', 'preferred', 3),
      req('AWS', 'supporting', 3)
    ],
    similar: [
      { title: 'Embedded Systems Engineer', score: 88 },
      { title: 'Network Engineer', score: 55 },
      { title: 'Backend Engineer', score: 50 }
    ]
  },
  {
    title: 'Blockchain Developer',
    category: 'Engineering',
    domain: 'Software Engineering',
    experienceLevel: 'All Levels',
    specializations: ['Smart Contracts', 'DeFi Protocols', 'Web3 Frontend Integration'],
    roadmapCategories: ['Solidity & EVM', 'Smart Contract Security', 'Web3 dApps'],
    description: 'Develops, audits and integrates smart contracts and decentralized Web3 applications.',
    requirements: [
      req('Blockchain', 'required', 5),
      req('Solidity', 'required', 5),
      req('JavaScript', 'required', 4),
      req('TypeScript', 'preferred', 4),
      req('React', 'supporting', 3),
      req('Git', 'required', 3)
    ],
    similar: [
      { title: 'Backend Engineer', score: 65 },
      { title: 'Full Stack Developer', score: 62 },
      { title: 'Security Engineer', score: 55 }
    ]
  },
  {
    title: 'AI Research Scientist',
    category: 'AI & Machine Learning',
    domain: 'Data Science & Analytics',
    experienceLevel: 'All Levels',
    specializations: ['Deep Learning Research', 'Model Evaluation', 'Scientific Computing'],
    roadmapCategories: ['Mathematical Foundations', 'Deep Learning Architectures', 'Experimental Benchmarking'],
    description: 'Investigates novel machine learning architectures, conducts reproducible experiments and publishes findings.',
    requirements: [
      req('Python', 'required', 5),
      req('Machine Learning', 'required', 5),
      req('Deep Learning', 'required', 5),
      req('PyTorch', 'required', 5),
      req('TensorFlow', 'preferred', 3),
      req('Communication', 'preferred', 3)
    ],
    similar: [
      { title: 'AI Engineer', score: 85 },
      { title: 'Machine Learning Engineer', score: 85 },
      { title: 'Data Scientist', score: 80 }
    ]
  },
  {
    title: 'Technical Support Engineer',
    category: 'Support & Operations',
    domain: 'Software Engineering',
    experienceLevel: 'Entry-Level / Graduate',
    specializations: ['Production Triage', 'Customer Engineering', 'SQL & API Debugging'],
    roadmapCategories: ['Linux & Networking Basics', 'API & SQL Troubleshooting', 'Customer Communication'],
    description: 'Diagnoses complex customer technical issues across APIs, databases, logs and cloud deployments.',
    requirements: [
      req('Linux', 'required', 4),
      req('SQL', 'required', 4),
      req('REST APIs', 'required', 4),
      req('Networking', 'preferred', 3),
      req('Communication', 'required', 5),
      req('Problem Solving', 'required', 4)
    ],
    similar: [
      { title: 'Network Engineer', score: 60 },
      { title: 'QA Automation Engineer', score: 58 },
      { title: 'Site Reliability Engineer', score: 55 }
    ]
  },
  {
    title: 'Enterprise Architect',
    category: 'Architecture',
    domain: 'Cloud & DevOps Engineering',
    experienceLevel: 'Senior / Lead',
    specializations: ['Platform Governance', 'Cloud Modernization', 'Cross-System Integration'],
    roadmapCategories: ['Enterprise Architecture', 'Cloud Strategy', 'Security & Compliance'],
    description: 'Aligns multi-system technical architecture, governance and cloud modernization with enterprise strategy.',
    requirements: [
      req('Enterprise Architecture', 'required', 5),
      req('AWS', 'required', 4),
      req('REST APIs', 'required', 4),
      req('PostgreSQL', 'preferred', 3),
      req('Network Security', 'preferred', 4),
      req('Communication', 'required', 4)
    ],
    similar: [
      { title: 'Cloud Solutions Architect', score: 85 },
      { title: 'Software Engineer', score: 65 },
      { title: 'Product Manager', score: 55 }
    ]
  },
  {
    title: 'Graduate Software Engineer',
    category: 'Engineering',
    domain: 'Software Engineering',
    experienceLevel: 'Entry-Level / Graduate',
    specializations: ['Full-Stack Foundations', 'Clean Code & Testing', 'Agile Delivery'],
    roadmapCategories: ['Core DSA & Git', 'Backend & Databases', 'Testing & Deployment'],
    description: 'Entry-level engineering track for final-year students and recent graduates building production software foundations.',
    requirements: [
      req('Data Structures and Algorithms', 'required', 5),
      req('Git', 'required', 4),
      req('Python', 'preferred', 4),
      req('JavaScript', 'preferred', 4),
      req('SQL', 'required', 3),
      req('Testing', 'preferred', 3),
      req('Problem Solving', 'required', 4)
    ],
    similar: [
      { title: 'Software Engineer', score: 92 },
      { title: 'Backend Engineer', score: 78 },
      { title: 'Full Stack Developer', score: 78 }
    ]
  }
];
