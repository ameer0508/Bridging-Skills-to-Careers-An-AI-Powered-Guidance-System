import type { RequirementImportance } from '../models/CareerRequirement.js';
import type { TaxonomyCareer, TaxonomyRequirement } from './careerTaxonomy.js';

const req = (
  skill: string,
  importance: RequirementImportance = 'required',
  weight = 4
): TaxonomyRequirement => ({ skill, importance, weight });

export interface CanonicalDomainDef {
  slug: string;
  name: string;
  description: string;
  specializations: string[];
  roles: Array<{
    title: string;
    category: string;
    description: string;
    experienceLevel?: string;
    specializations?: string[];
    roadmapCategories?: string[];
    requirements: TaxonomyRequirement[];
    similarTitles?: string[];
  }>;
}

/** Maps legacy taxonomy domain names to the 15 canonical domains. */
export const CANONICAL_DOMAIN_ALIAS: Record<string, string> = {
  'Cloud & DevOps Engineering': 'Cloud & DevOps',
  'Business & Management': 'Business & Consulting',
  'Design & Product': 'UI/UX & Design',
  'Finance & FinTech': 'Finance & Fintech',
  'Digital Marketing': 'Digital Marketing & Analytics',
  'Embedded & Hardware Systems': 'Electronics & Embedded Systems',
  'Healthcare & Health Informatics': 'Healthcare Informatics',
};

export function normalizeCanonicalDomain(domain: string): string {
  const trimmed = domain.trim();
  return CANONICAL_DOMAIN_ALIAS[trimmed] || trimmed;
}

/**
 * 15 Primary Career Domains × 10 curated roles each (150 roles total).
 * All requirements reference canonical skill names present in SKILL_LEXICON.
 */
export const EXPANDED_DOMAIN_CATALOGUE: CanonicalDomainDef[] = [
  {
    slug: 'software-engineering',
    name: 'Software Engineering',
    description: 'Enterprise systems, architecture, and backend infrastructure.',
    specializations: ['Distributed Systems', 'Microservices', 'System Design', 'API Architecture', 'Database Optimization'],
    roles: [
      {
        title: 'Software Engineer',
        category: 'Engineering',
        description: 'Designs, builds and maintains software systems across the stack.',
        requirements: [req('Data Structures and Algorithms', 'required', 5), req('Git', 'required', 4), req('Python', 'preferred', 4), req('SQL', 'required', 3), req('REST APIs', 'preferred', 3), req('Testing', 'supporting', 3)],
      },
      {
        title: 'Backend Engineer',
        category: 'Engineering',
        description: 'Builds server-side services, data stores and APIs.',
        requirements: [req('Node.js', 'preferred', 4), req('Python', 'preferred', 4), req('SQL', 'required', 4), req('REST APIs', 'required', 5), req('Docker', 'supporting', 3), req('Git', 'required', 3)],
      },
      {
        title: 'Frontend Engineer',
        category: 'Engineering',
        description: 'Builds accessible, performant user interfaces for the web.',
        requirements: [req('JavaScript', 'required', 5), req('HTML', 'required', 4), req('CSS', 'required', 4), req('React', 'required', 5), req('TypeScript', 'preferred', 4), req('Git', 'preferred', 3)],
      },
      {
        title: 'Full Stack Engineer',
        category: 'Engineering',
        description: 'Engineers end-to-end client interfaces, backend APIs and database schemas.',
        requirements: [req('TypeScript', 'required', 5), req('React', 'required', 4), req('Node.js', 'required', 4), req('PostgreSQL', 'preferred', 4), req('Docker', 'preferred', 3), req('Git', 'required', 3)],
      },
      {
        title: 'Software Development Engineer',
        category: 'Engineering',
        description: 'Solves algorithmic and systems challenges to deliver scalable product features.',
        requirements: [req('Data Structures and Algorithms', 'required', 5), req('Java', 'preferred', 4), req('Python', 'preferred', 4), req('SQL', 'required', 3), req('Testing', 'preferred', 3), req('Git', 'required', 3)],
      },
      {
        title: 'Systems Software Engineer',
        category: 'Engineering',
        description: 'Builds low-level operating system tooling, runtimes and high-throughput services.',
        requirements: [req('C++', 'required', 5), req('C', 'required', 4), req('Linux', 'required', 5), req('Data Structures and Algorithms', 'required', 4), req('Git', 'required', 3)],
      },
      {
        title: 'Enterprise Software Engineer',
        category: 'Engineering',
        description: 'Develops robust enterprise integrations, ERP workflows and business services.',
        requirements: [req('Java', 'required', 5), req('Spring Boot', 'preferred', 4), req('SQL', 'required', 4), req('Enterprise Architecture', 'preferred', 3), req('REST APIs', 'required', 4)],
      },
      {
        title: 'Software Architect',
        category: 'Architecture',
        description: 'Defines system boundaries, scalability patterns and technical standards across teams.',
        experienceLevel: 'Senior / Lead',
        requirements: [req('Enterprise Architecture', 'required', 5), req('Microservices', 'required', 4), req('REST APIs', 'required', 4), req('AWS', 'preferred', 4), req('PostgreSQL', 'preferred', 3), req('Docker', 'preferred', 3)],
      },
      {
        title: 'API Developer',
        category: 'Engineering',
        description: 'Designs, secures and versions REST and GraphQL interfaces for internal and partner apps.',
        requirements: [req('REST APIs', 'required', 5), req('GraphQL', 'preferred', 4), req('Node.js', 'preferred', 4), req('PostgreSQL', 'required', 3), req('Postman', 'preferred', 3), req('Git', 'required', 3)],
      },
      {
        title: 'Platform Engineer',
        category: 'Engineering',
        description: 'Builds internal developer platforms, CI tooling and reusable service templates.',
        requirements: [req('Linux', 'required', 4), req('Docker', 'required', 4), req('Kubernetes', 'preferred', 4), req('Go', 'preferred', 4), req('CI/CD', 'required', 4), req('Git', 'required', 3)],
      },
      {
        title: 'Graduate Software Engineer',
        category: 'Engineering',
        description: 'Entry-level engineering track for final-year students and recent graduates.',
        experienceLevel: 'Entry-Level / Graduate',
        requirements: [req('Data Structures and Algorithms', 'required', 5), req('Git', 'required', 4), req('Python', 'preferred', 4), req('JavaScript', 'preferred', 4), req('SQL', 'required', 3), req('Testing', 'preferred', 3)],
      },
      {
        title: 'QA Automation Engineer',
        category: 'Engineering',
        description: 'Designs and automates software tests across UI, API and performance suites.',
        requirements: [req('Testing', 'required', 5), req('Selenium', 'required', 4), req('Playwright', 'preferred', 3), req('Python', 'preferred', 4), req('Git', 'required', 3)],
      },
    ],
  },
  {
    slug: 'ai-ml',
    name: 'Artificial Intelligence & Machine Learning',
    description: 'LLMs, computer vision, neural networks, and RAG pipelines.',
    specializations: ['PyTorch / TensorFlow', 'Vector Databases', 'Prompt Engineering', 'MLOps', 'Computer Vision'],
    roles: [
      {
        title: 'AI Engineer',
        category: 'AI & Machine Learning',
        description: 'Designs, integrates and deploys production AI, LLM and deep learning applications.',
        requirements: [req('Python', 'required', 5), req('Machine Learning', 'required', 5), req('Deep Learning', 'required', 4), req('PyTorch', 'preferred', 4), req('REST APIs', 'required', 4), req('Docker', 'preferred', 3)],
      },
      {
        title: 'Machine Learning Engineer',
        category: 'AI & Machine Learning',
        description: 'Builds, trains and deploys production machine learning pipelines.',
        requirements: [req('Python', 'required', 5), req('Machine Learning', 'required', 5), req('scikit-learn', 'required', 4), req('TensorFlow', 'preferred', 4), req('PyTorch', 'preferred', 4), req('Docker', 'preferred', 3)],
      },
      {
        title: 'Deep Learning Engineer',
        category: 'AI & Machine Learning',
        description: 'Architects and optimizes neural network models for vision, speech and sequence tasks.',
        requirements: [req('Python', 'required', 5), req('Deep Learning', 'required', 5), req('PyTorch', 'required', 5), req('TensorFlow', 'preferred', 4), req('NumPy', 'required', 3)],
      },
      {
        title: 'NLP Engineer',
        category: 'AI & Machine Learning',
        description: 'Builds text classification, semantic retrieval, entity extraction and language models.',
        requirements: [req('Python', 'required', 5), req('NLP', 'required', 5), req('Machine Learning', 'required', 4), req('PyTorch', 'preferred', 4), req('LLMs', 'preferred', 4)],
      },
      {
        title: 'Computer Vision Engineer',
        category: 'AI & Machine Learning',
        description: 'Develops image recognition, object detection and visual inspection pipelines.',
        requirements: [req('Python', 'required', 5), req('Computer Vision', 'required', 5), req('Deep Learning', 'required', 4), req('PyTorch', 'required', 4), req('TensorFlow', 'preferred', 3)],
      },
      {
        title: 'Generative AI Engineer',
        category: 'AI & Machine Learning',
        description: 'Builds generative workflows, structured prompting, guardrails and multi-agent systems.',
        requirements: [req('Python', 'required', 5), req('LLMs', 'required', 5), req('Prompt Engineering', 'required', 5), req('LangChain', 'preferred', 4), req('FastAPI', 'preferred', 4)],
      },
      {
        title: 'LLM Engineer',
        category: 'AI & Machine Learning',
        description: 'Fine-tunes, evaluates and serves large language models with low latency and high reliability.',
        requirements: [req('Python', 'required', 5), req('LLMs', 'required', 5), req('PyTorch', 'required', 4), req('Prompt Engineering', 'required', 4), req('Docker', 'preferred', 3)],
      },
      {
        title: 'MLOps Engineer',
        category: 'AI & Machine Learning',
        description: 'Automates model training pipelines, versioning, monitoring and scalable serving.',
        requirements: [req('Python', 'required', 5), req('Docker', 'required', 5), req('Kubernetes', 'required', 4), req('CI/CD', 'required', 4), req('Machine Learning', 'required', 4), req('AWS', 'preferred', 3)],
      },
      {
        title: 'RAG Engineer',
        category: 'AI & Machine Learning',
        description: 'Designs retrieval-augmented generation pipelines, chunking strategies and semantic search.',
        requirements: [req('Python', 'required', 5), req('LLMs', 'required', 5), req('LangChain', 'required', 4), req('NLP', 'preferred', 4), req('Elasticsearch', 'preferred', 3), req('FastAPI', 'preferred', 4)],
      },
      {
        title: 'Applied AI Developer',
        category: 'AI & Machine Learning',
        description: 'Integrates AI inference APIs, structured outputs and evaluation harnesses into apps.',
        requirements: [req('Python', 'required', 4), req('TypeScript', 'preferred', 4), req('LLMs', 'required', 4), req('REST APIs', 'required', 4), req('Prompt Engineering', 'required', 4)],
      },
    ],
  },
  {
    slug: 'data-science',
    name: 'Data Science & Analytics',
    description: 'Big data pipelines, statistical modeling, and business intelligence.',
    specializations: ['Pandas & NumPy', 'SQL & Data Warehousing', 'PowerBI / Tableau', 'Predictive Modeling'],
    roles: [
      {
        title: 'Data Analyst',
        category: 'Data',
        description: 'Turns operational data into metrics, dashboards and clear findings.',
        requirements: [req('SQL', 'required', 5), req('Excel', 'required', 4), req('Python', 'preferred', 3), req('Pandas', 'preferred', 3), req('Data Visualization', 'required', 4), req('Power BI', 'supporting', 3)],
      },
      {
        title: 'Data Scientist',
        category: 'Data',
        description: 'Models complex datasets and builds predictive and analytical solutions.',
        requirements: [req('Python', 'required', 5), req('SQL', 'required', 4), req('Machine Learning', 'required', 5), req('Pandas', 'required', 4), req('NumPy', 'preferred', 3), req('Statistics', 'required', 4)],
      },
      {
        title: 'Data Engineer',
        category: 'Data',
        description: 'Builds and maintains data pipelines, warehouses and batch/streaming ingestion.',
        requirements: [req('SQL', 'required', 5), req('Python', 'required', 5), req('ETL', 'required', 4), req('Data Warehousing', 'required', 4), req('Apache Spark', 'preferred', 4), req('Airflow', 'preferred', 3)],
      },
      {
        title: 'Analytics Engineer',
        category: 'Data',
        description: 'Transforms raw warehouse data into tested, documented analytics models.',
        requirements: [req('SQL', 'required', 5), req('Python', 'preferred', 4), req('Data Modeling', 'required', 5), req('Git', 'required', 3), req('PostgreSQL', 'preferred', 4)],
      },
      {
        title: 'Business Intelligence Analyst',
        category: 'Data',
        description: 'Builds interactive dashboards, KPI layers and reporting workflows.',
        requirements: [req('Power BI', 'required', 5), req('SQL', 'required', 5), req('Data Modeling', 'required', 4), req('ETL', 'preferred', 3), req('Data Visualization', 'required', 4), req('Excel', 'required', 4)],
      },
      {
        title: 'Business Intelligence Developer',
        category: 'Data',
        description: 'Develops semantic BI models, DAX/SQL datasets and automated enterprise reports.',
        requirements: [req('Power BI', 'required', 5), req('Tableau', 'preferred', 4), req('SQL', 'required', 5), req('Data Warehousing', 'required', 4), req('ETL', 'preferred', 3)],
      },
      {
        title: 'Big Data Engineer',
        category: 'Data',
        description: 'Architects distributed batch and streaming pipelines at high volume.',
        requirements: [req('Apache Spark', 'required', 5), req('Kafka', 'required', 4), req('Hadoop', 'preferred', 3), req('Python', 'required', 4), req('SQL', 'required', 4)],
      },
      {
        title: 'Data Warehouse Engineer',
        category: 'Data',
        description: 'Designs star schemas, dimensional models and analytical storage layers.',
        requirements: [req('Data Warehousing', 'required', 5), req('Data Modeling', 'required', 5), req('SQL', 'required', 5), req('ETL', 'required', 4), req('PostgreSQL', 'preferred', 3)],
      },
      {
        title: 'Decision Scientist',
        category: 'Data',
        description: 'Applies statistical experimentation and causal inference to guide business strategy.',
        requirements: [req('Statistics', 'required', 5), req('Python', 'required', 4), req('SQL', 'required', 4), req('Data Visualization', 'preferred', 4), req('Communication', 'required', 4)],
      },
      {
        title: 'Database Administrator',
        category: 'Data',
        description: 'Administers, tunes, secures and scales relational and NoSQL databases.',
        requirements: [req('SQL', 'required', 5), req('PostgreSQL', 'required', 5), req('MongoDB', 'preferred', 4), req('Linux', 'preferred', 4), req('Data Modeling', 'preferred', 3)],
      },
    ],
  },
  {
    slug: 'cybersecurity',
    name: 'Cybersecurity',
    description: 'Application security, penetration testing, SOC, and cloud security.',
    specializations: ['Cloud Security (AWS/GCP)', 'Penetration Testing', 'SIEM & Threat Detection', 'Zero Trust Architecture'],
    roles: [
      {
        title: 'Cybersecurity Analyst',
        category: 'Security',
        description: 'Monitors, assesses and hardens systems against security threats.',
        requirements: [req('Network Security', 'required', 5), req('Linux', 'required', 4), req('SIEM', 'preferred', 4), req('Vulnerability Assessment', 'required', 4), req('OWASP', 'preferred', 3)],
      },
      {
        title: 'Security Engineer',
        category: 'Security',
        description: 'Hardens applications, cloud environments and CI/CD pipelines against active threats.',
        requirements: [req('Network Security', 'required', 5), req('Linux', 'required', 4), req('Networking', 'required', 4), req('Python', 'preferred', 4), req('AWS', 'preferred', 4)],
      },
      {
        title: 'Application Security Engineer',
        category: 'Security',
        description: 'Performs threat modeling, SAST/DAST triage and secure code reviews.',
        requirements: [req('OWASP', 'required', 5), req('Penetration Testing', 'preferred', 4), req('Python', 'preferred', 4), req('JavaScript', 'preferred', 3), req('CI/CD', 'preferred', 3)],
      },
      {
        title: 'Cloud Security Engineer',
        category: 'Security',
        description: 'Secures IAM policies, Kubernetes clusters and multi-account cloud workloads.',
        requirements: [req('AWS', 'required', 5), req('Network Security', 'required', 4), req('Kubernetes', 'preferred', 4), req('Terraform', 'preferred', 3), req('Linux', 'required', 4)],
      },
      {
        title: 'Penetration Tester',
        category: 'Security',
        description: 'Executes authorized offensive security testing across web apps, APIs and networks.',
        requirements: [req('Penetration Testing', 'required', 5), req('OWASP', 'required', 5), req('Network Security', 'required', 4), req('Linux', 'required', 4), req('Python', 'preferred', 3)],
      },
      {
        title: 'SOC Analyst',
        category: 'Security',
        description: 'Triages SIEM alerts, investigates incidents and executes containment playbooks.',
        requirements: [req('SIEM', 'required', 5), req('Network Security', 'required', 4), req('Networking', 'required', 4), req('Linux', 'preferred', 3), req('Vulnerability Assessment', 'preferred', 4)],
      },
      {
        title: 'Security Operations Engineer',
        category: 'Security',
        description: 'Automates threat detection pipelines, telemetry ingestion and incident response.',
        requirements: [req('SIEM', 'required', 5), req('Python', 'required', 4), req('Linux', 'required', 4), req('Network Security', 'required', 4), req('Docker', 'supporting', 3)],
      },
      {
        title: 'Vulnerability Analyst',
        category: 'Security',
        description: 'Scans infrastructure and dependencies, prioritizes CVEs and tracks remediation.',
        requirements: [req('Vulnerability Assessment', 'required', 5), req('Network Security', 'required', 4), req('OWASP', 'preferred', 4), req('Linux', 'preferred', 3), req('Networking', 'required', 3)],
      },
      {
        title: 'Digital Forensics Analyst',
        category: 'Security',
        description: 'Investigates security breaches, preserves artifacts and reconstructs attack timelines.',
        requirements: [req('Linux', 'required', 4), req('Network Security', 'required', 4), req('Cryptography', 'preferred', 4), req('SIEM', 'preferred', 4), req('Networking', 'required', 4)],
      },
      {
        title: 'Security Architect',
        category: 'Security',
        description: 'Designs enterprise zero-trust, cryptography and compliance security architectures.',
        experienceLevel: 'Senior / Lead',
        requirements: [req('Network Security', 'required', 5), req('Enterprise Architecture', 'required', 4), req('Cryptography', 'required', 4), req('AWS', 'preferred', 4), req('OWASP', 'preferred', 3)],
      },
    ],
  },
  {
    slug: 'cloud-devops',
    name: 'Cloud & DevOps',
    description: 'Kubernetes, CI/CD, Terraform, and infrastructure as code.',
    specializations: ['Kubernetes & Helm', 'Docker Containers', 'Terraform', 'GitHub Actions CI/CD', 'AWS / Azure'],
    roles: [
      {
        title: 'Cloud Engineer',
        category: 'Cloud & Infrastructure',
        description: 'Designs, deploys and operates resilient cloud infrastructure.',
        requirements: [req('AWS', 'required', 5), req('Linux', 'required', 4), req('Networking', 'required', 4), req('Docker', 'preferred', 4), req('Terraform', 'preferred', 3), req('Python', 'supporting', 3)],
      },
      {
        title: 'Cloud DevOps Engineer',
        category: 'Cloud & Infrastructure',
        description: 'Automates cloud infrastructure, CI/CD pipelines, containers and observability.',
        requirements: [req('Docker', 'required', 5), req('Kubernetes', 'required', 5), req('AWS', 'required', 5), req('Linux', 'required', 4), req('CI/CD', 'required', 4), req('Terraform', 'preferred', 4), req('Prometheus', 'supporting', 3)],
      },
      {
        title: 'DevOps Engineer',
        category: 'Cloud & Infrastructure',
        description: 'Automates build, test, deployment and infrastructure management.',
        requirements: [req('Linux', 'required', 4), req('Docker', 'required', 5), req('Kubernetes', 'preferred', 4), req('CI/CD', 'required', 5), req('Git', 'required', 4), req('AWS', 'preferred', 4)],
      },
      {
        title: 'Site Reliability Engineer',
        category: 'Cloud & Infrastructure',
        description: 'Ensures high availability, latency SLOs and resilient production operations.',
        requirements: [req('Site Reliability Engineering', 'required', 5), req('Linux', 'required', 5), req('Kubernetes', 'required', 4), req('Prometheus', 'required', 4), req('Grafana', 'preferred', 3), req('Docker', 'required', 4)],
      },
      {
        title: 'Cloud Solutions Architect',
        category: 'Cloud & Infrastructure',
        description: 'Designs scalable, fault-tolerant and cost-effective multi-region cloud systems.',
        experienceLevel: 'Senior / Lead',
        requirements: [req('AWS', 'required', 5), req('Enterprise Architecture', 'required', 4), req('Kubernetes', 'preferred', 4), req('Terraform', 'preferred', 4), req('Networking', 'required', 4)],
      },
      {
        title: 'Kubernetes Engineer',
        category: 'Cloud & Infrastructure',
        description: 'Operates container orchestration clusters, service meshes and workload autoscaling.',
        requirements: [req('Kubernetes', 'required', 5), req('Docker', 'required', 5), req('Linux', 'required', 4), req('Prometheus', 'preferred', 4), req('CI/CD', 'preferred', 4)],
      },
      {
        title: 'Infrastructure Engineer',
        category: 'Cloud & Infrastructure',
        description: 'Maintains core compute, storage, Linux servers and hybrid cloud networking.',
        requirements: [req('Linux', 'required', 5), req('Networking', 'required', 4), req('Terraform', 'required', 4), req('AWS', 'preferred', 4), req('Ansible', 'preferred', 3)],
      },
      {
        title: 'Platform Reliability Engineer',
        category: 'Cloud & Infrastructure',
        description: 'Combines platform automation with SRE observability, alerting and chaos testing.',
        requirements: [req('Site Reliability Engineering', 'required', 5), req('Kubernetes', 'required', 4), req('Prometheus', 'required', 4), req('Grafana', 'preferred', 4), req('Terraform', 'preferred', 4)],
      },
      {
        title: 'Cloud Automation Engineer',
        category: 'Cloud & Infrastructure',
        description: 'Scripts infrastructure provisioning, policy checks and zero-touch cloud deployments.',
        requirements: [req('Python', 'required', 4), req('Terraform', 'required', 5), req('CI/CD', 'required', 4), req('AWS', 'required', 4), req('Ansible', 'preferred', 4)],
      },
      {
        title: 'Infrastructure as Code Engineer',
        category: 'Cloud & Infrastructure',
        description: 'Builds reusable Terraform modules, immutable images and GitOps deployment workflows.',
        requirements: [req('Terraform', 'required', 5), req('Ansible', 'preferred', 4), req('Git', 'required', 4), req('CI/CD', 'required', 4), req('AWS', 'required', 4), req('Docker', 'preferred', 3)],
      },
    ],
  },
  {
    slug: 'web-fullstack',
    name: 'Web & Full Stack Development',
    description: 'React, Node.js, modern web frameworks, and client UX.',
    specializations: ['React 19 & Next.js', 'Node.js & Express', 'TypeScript', 'Tailwind CSS', 'GraphQL'],
    roles: [
      {
        title: 'Full Stack Developer',
        category: 'Engineering',
        description: 'Delivers end-to-end web features across front end, back end and data layers.',
        requirements: [req('JavaScript', 'required', 5), req('React', 'required', 4), req('Node.js', 'required', 4), req('SQL', 'preferred', 3), req('Git', 'required', 3), req('REST APIs', 'required', 4)],
      },
      {
        title: 'React Developer',
        category: 'Engineering',
        description: 'Builds modern component-driven web applications using React and TypeScript.',
        requirements: [req('React', 'required', 5), req('TypeScript', 'required', 4), req('JavaScript', 'required', 5), req('Tailwind CSS', 'preferred', 3), req('Redux', 'preferred', 3)],
      },
      {
        title: 'Angular Developer',
        category: 'Engineering',
        description: 'Develops enterprise single-page applications using Angular and TypeScript.',
        requirements: [req('Angular', 'required', 5), req('TypeScript', 'required', 5), req('HTML', 'required', 4), req('CSS', 'required', 4), req('REST APIs', 'preferred', 3)],
      },
      {
        title: 'Vue.js Developer',
        category: 'Engineering',
        description: 'Crafts reactive web interfaces and SPAs with Vue.js and modern build tooling.',
        requirements: [req('Vue.js', 'required', 5), req('JavaScript', 'required', 5), req('TypeScript', 'preferred', 4), req('CSS', 'required', 4), req('Vite', 'preferred', 3)],
      },
      {
        title: 'Node.js Developer',
        category: 'Engineering',
        description: 'Builds scalable Express/Fastify APIs, real-time services and MongoDB/SQL backends.',
        requirements: [req('Node.js', 'required', 5), req('Express.js', 'required', 4), req('TypeScript', 'preferred', 4), req('MongoDB', 'preferred', 4), req('REST APIs', 'required', 4)],
      },
      {
        title: 'Web Application Developer',
        category: 'Engineering',
        description: 'Creates responsive, database-backed web apps from prototype to deployment.',
        requirements: [req('HTML', 'required', 4), req('CSS', 'required', 4), req('JavaScript', 'required', 5), req('React', 'preferred', 4), req('Node.js', 'preferred', 4), req('TypeScript', 'preferred', 4), req('PostgreSQL', 'preferred', 3), req('Testing', 'supporting', 3)],
      },
      {
        title: 'UI Engineer',
        category: 'Engineering',
        description: 'Bridges design systems and frontend engineering with accessible, fluid UI components.',
        requirements: [req('React', 'required', 5), req('CSS', 'required', 5), req('Tailwind CSS', 'preferred', 4), req('TypeScript', 'required', 4), req('Figma', 'preferred', 3)],
      },
      {
        title: 'Backend Web Developer',
        category: 'Engineering',
        description: 'Implements server-rendered web backends, authentication and relational data models.',
        requirements: [req('Node.js', 'preferred', 4), req('Django', 'preferred', 4), req('PostgreSQL', 'required', 4), req('REST APIs', 'required', 5), req('Redis', 'supporting', 3)],
      },
      {
        title: 'API Integration Developer',
        category: 'Engineering',
        description: 'Connects third-party webhooks, OAuth flows and GraphQL/REST web services.',
        requirements: [req('REST APIs', 'required', 5), req('GraphQL', 'preferred', 4), req('TypeScript', 'required', 4), req('Node.js', 'required', 4), req('Postman', 'preferred', 3)],
      },
      {
        title: 'Web Performance Engineer',
        category: 'Engineering',
        description: 'Optimizes Core Web Vitals, bundle splitting, caching and rendering performance.',
        requirements: [req('JavaScript', 'required', 5), req('React', 'required', 4), req('Next.js', 'preferred', 4), req('Webpack', 'preferred', 3), req('Vite', 'preferred', 3)],
      },
    ],
  },
  {
    slug: 'mobile-dev',
    name: 'Mobile Development',
    description: 'iOS Swift, Android Kotlin, React Native, and cross-platform apps.',
    specializations: ['React Native', 'Swift & SwiftUI', 'Kotlin', 'Flutter', 'Mobile System Design'],
    roles: [
      {
        title: 'Mobile App Developer',
        category: 'Engineering',
        description: 'Builds mobile applications for iOS and Android platforms.',
        requirements: [req('React Native', 'preferred', 4), req('Flutter', 'preferred', 4), req('Android', 'preferred', 4), req('iOS', 'preferred', 4), req('REST APIs', 'required', 4), req('Git', 'required', 3)],
      },
      {
        title: 'Android Developer',
        category: 'Engineering',
        description: 'Builds native Android experiences with Kotlin, Jetpack and Material design.',
        requirements: [req('Android', 'required', 5), req('Java', 'preferred', 4), req('REST APIs', 'required', 4), req('SQLite', 'preferred', 3), req('Git', 'required', 3)],
      },
      {
        title: 'iOS Developer',
        category: 'Engineering',
        description: 'Develops native Apple ecosystem apps using Swift and SwiftUI.',
        requirements: [req('iOS', 'required', 5), req('Swift', 'required', 5), req('SwiftUI', 'required', 4), req('REST APIs', 'required', 4), req('Git', 'required', 3)],
      },
      {
        title: 'React Native Developer',
        category: 'Engineering',
        description: 'Ships cross-platform iOS and Android apps sharing TypeScript and React logic.',
        requirements: [req('React Native', 'required', 5), req('React', 'required', 4), req('TypeScript', 'required', 4), req('JavaScript', 'required', 4), req('REST APIs', 'required', 3)],
      },
      {
        title: 'Flutter Developer',
        category: 'Engineering',
        description: 'Creates high-frame-rate multi-platform mobile apps using Flutter.',
        requirements: [req('Flutter', 'required', 5), req('Firebase', 'preferred', 4), req('REST APIs', 'required', 4), req('Android', 'preferred', 3), req('Git', 'required', 3)],
      },
      {
        title: 'Mobile Application Engineer',
        category: 'Engineering',
        description: 'Architects offline-first mobile storage, push sync and telemetry.',
        requirements: [req('Android', 'preferred', 4), req('iOS', 'preferred', 4), req('SQLite', 'required', 4), req('Firebase', 'preferred', 3), req('Testing', 'preferred', 3)],
      },
      {
        title: 'Swift Developer',
        category: 'Engineering',
        description: 'Specializes in Swift concurrency, SwiftUI architecture and iOS frameworks.',
        requirements: [req('Swift', 'required', 5), req('SwiftUI', 'required', 5), req('iOS', 'required', 4), req('Git', 'required', 3)],
      },
      {
        title: 'Cross-Platform Mobile Developer',
        category: 'Engineering',
        description: 'Delivers unified mobile codebases across Android and iOS targets.',
        requirements: [req('React Native', 'required', 4), req('Flutter', 'preferred', 4), req('TypeScript', 'preferred', 4), req('Firebase', 'preferred', 3), req('REST APIs', 'required', 4)],
      },
      {
        title: 'Mobile UI Engineer',
        category: 'Engineering',
        description: 'Implements responsive mobile layouts, animations and accessible touch interactions.',
        requirements: [req('React Native', 'preferred', 4), req('SwiftUI', 'preferred', 4), req('UI Design', 'required', 4), req('Figma', 'preferred', 4), req('CSS', 'supporting', 3)],
      },
      {
        title: 'Mobile QA Automation Engineer',
        category: 'Engineering',
        description: 'Builds automated device-farm test suites using Appium and CI pipelines.',
        requirements: [req('Appium', 'required', 5), req('Testing', 'required', 5), req('Android', 'preferred', 4), req('iOS', 'preferred', 4), req('CI/CD', 'preferred', 3)],
      },
    ],
  },
  {
    slug: 'product-management',
    name: 'Product Management',
    description: 'Product strategy, roadmap execution, and user research.',
    specializations: ['Agile & Scrum', 'User Analytics', 'Feature Prioritization', 'Product Growth'],
    roles: [
      {
        title: 'Product Manager',
        category: 'Product',
        description: 'Owns product direction, prioritisation and delivery outcomes.',
        requirements: [req('Product Strategy', 'required', 5), req('Agile', 'required', 4), req('User Research', 'preferred', 4), req('Communication', 'required', 4), req('SQL', 'supporting', 2)],
      },
      {
        title: 'Associate Product Manager',
        category: 'Product',
        description: 'Entry-level product role supporting feature specs, user interviews and sprints.',
        experienceLevel: 'Entry-Level / Graduate',
        requirements: [req('Product Strategy', 'required', 4), req('Agile', 'required', 4), req('User Research', 'required', 4), req('Communication', 'required', 4), req('Jira', 'preferred', 3)],
      },
      {
        title: 'Technical Product Manager',
        category: 'Product',
        description: 'Leads developer platforms, APIs and AI/data infrastructure roadmaps.',
        requirements: [req('Product Strategy', 'required', 5), req('REST APIs', 'preferred', 4), req('SQL', 'preferred', 4), req('Agile', 'required', 4), req('Communication', 'required', 4)],
      },
      {
        title: 'Product Analyst',
        category: 'Product',
        description: 'Analyzes funnel telemetry, cohort retention and A/B test outcomes.',
        requirements: [req('SQL', 'required', 5), req('Product Strategy', 'required', 4), req('Data Visualization', 'required', 4), req('Statistics', 'preferred', 3), req('Excel', 'preferred', 3)],
      },
      {
        title: 'Product Operations Analyst',
        category: 'Product',
        description: 'Streamlines release processes, product tooling and cross-team KPI reporting.',
        requirements: [req('Jira', 'required', 4), req('Agile', 'required', 4), req('SQL', 'preferred', 4), req('Project Management', 'required', 4), req('Communication', 'required', 4)],
      },
      {
        title: 'Product Strategy Analyst',
        category: 'Product',
        description: 'Evaluates market positioning, pricing tiers and product portfolio opportunities.',
        requirements: [req('Product Strategy', 'required', 5), req('Requirements Analysis', 'required', 4), req('Excel', 'required', 4), req('Communication', 'required', 4)],
      },
      {
        title: 'Growth Product Manager',
        category: 'Product',
        description: 'Drives user activation, onboarding conversion and retention experiments.',
        requirements: [req('Product Strategy', 'required', 5), req('Google Analytics', 'preferred', 4), req('SQL', 'preferred', 4), req('User Research', 'required', 4)],
      },
      {
        title: 'Platform Product Manager',
        category: 'Product',
        description: 'Defines internal tooling, identity services and shared platform capabilities.',
        requirements: [req('Product Strategy', 'required', 5), req('Microservices', 'preferred', 3), req('Agile', 'required', 4), req('Requirements Analysis', 'required', 4)],
      },
      {
        title: 'Product Owner',
        category: 'Product',
        description: 'Manages sprint backlogs, acceptance criteria and stakeholder alignment.',
        requirements: [req('Agile', 'required', 5), req('Jira', 'required', 4), req('Requirements Analysis', 'required', 4), req('Product Strategy', 'preferred', 4), req('Communication', 'required', 4)],
      },
      {
        title: 'Product Research Analyst',
        category: 'Product',
        description: 'Synthesizes qualitative interviews and usage metrics into product opportunities.',
        requirements: [req('User Research', 'required', 5), req('Product Strategy', 'required', 4), req('Communication', 'required', 4), req('Data Visualization', 'preferred', 3)],
      },
    ],
  },
  {
    slug: 'ui-ux-design',
    name: 'UI/UX & Design',
    description: 'Design systems, user research, wireframing, and interactive prototyping.',
    specializations: ['Figma Design Systems', 'User Research', 'Prototyping', 'Accessibility (WCAG)'],
    roles: [
      {
        title: 'UI/UX Designer',
        category: 'Design',
        description: 'Researches user needs and designs intuitive interfaces.',
        requirements: [req('Figma', 'required', 5), req('User Research', 'required', 4), req('Wireframing', 'required', 4), req('Prototyping', 'required', 4), req('UI Design', 'required', 5)],
      },
      {
        title: 'UI Designer',
        category: 'Design',
        description: 'Crafts visual layouts, typography, color systems and component polish.',
        requirements: [req('UI Design', 'required', 5), req('Figma', 'required', 5), req('Adobe XD', 'preferred', 3), req('Prototyping', 'preferred', 4), req('CSS', 'supporting', 2)],
      },
      {
        title: 'UX Designer',
        category: 'Design',
        description: 'Maps user journeys, information flows and low-to-high-fidelity wireframes.',
        requirements: [req('User Research', 'required', 5), req('Wireframing', 'required', 5), req('Prototyping', 'required', 4), req('Figma', 'required', 4), req('Communication', 'required', 3)],
      },
      {
        title: 'Product Designer',
        category: 'Design',
        description: 'Owns end-to-end UX discovery, interaction design and product UI delivery.',
        requirements: [req('Figma', 'required', 5), req('User Research', 'required', 4), req('Prototyping', 'required', 4), req('UI Design', 'required', 4), req('Product Strategy', 'preferred', 3)],
      },
      {
        title: 'UX Researcher',
        category: 'Design',
        description: 'Designs usability studies, interviews and heuristic evaluations.',
        requirements: [req('User Research', 'required', 5), req('Communication', 'required', 5), req('Wireframing', 'preferred', 3), req('Data Visualization', 'supporting', 3)],
      },
      {
        title: 'Interaction Designer',
        category: 'Design',
        description: 'Designs micro-interactions, navigation patterns and responsive state transitions.',
        requirements: [req('Prototyping', 'required', 5), req('Figma', 'required', 5), req('Wireframing', 'required', 4), req('UI Design', 'required', 4)],
      },
      {
        title: 'Visual Designer',
        category: 'Design',
        description: 'Shapes brand identity, visual hierarchy and digital marketing/product aesthetics.',
        requirements: [req('UI Design', 'required', 5), req('Figma', 'required', 4), req('Adobe XD', 'preferred', 4), req('CSS', 'supporting', 2)],
      },
      {
        title: 'UX Engineer',
        category: 'Design',
        description: 'Prototypes interactive design systems directly in HTML, CSS, React and TypeScript.',
        requirements: [req('Figma', 'required', 4), req('React', 'required', 4), req('CSS', 'required', 5), req('HTML', 'required', 4), req('Prototyping', 'required', 4)],
      },
      {
        title: 'Design Systems Designer',
        category: 'Design',
        description: 'Maintains tokenized component libraries, design guidelines and accessibility parity.',
        requirements: [req('Figma', 'required', 5), req('UI Design', 'required', 5), req('CSS', 'preferred', 3), req('Documentation' in {} ? 'Communication' : 'Communication', 'required', 4)],
      },
      {
        title: 'Web Designer',
        category: 'Design',
        description: 'Designs responsive websites, landing pages and accessible web typography.',
        requirements: [req('UI Design', 'required', 5), req('HTML', 'required', 4), req('CSS', 'required', 4), req('Figma', 'required', 4), req('WordPress', 'supporting', 3)],
      },
    ],
  },
  {
    slug: 'business-consulting',
    name: 'Business & Consulting',
    description: 'Strategy consulting, process optimization, and operations management.',
    specializations: ['Business Strategy', 'Financial Modeling', 'Process Automation', 'Stakeholder Management'],
    roles: [
      {
        title: 'Business Analyst',
        category: 'Business',
        description: 'Translates business needs into requirements and measurable outcomes.',
        requirements: [req('Excel', 'required', 4), req('SQL', 'preferred', 4), req('Requirements Analysis', 'required', 5), req('Data Visualization', 'preferred', 3), req('Communication', 'required', 4)],
      },
      {
        title: 'Management Consultant',
        category: 'Business',
        description: 'Advises leadership on organizational strategy, market entry and cost structure.',
        requirements: [req('Communication', 'required', 5), req('Excel', 'required', 5), req('Problem Solving', 'required', 5), req('Requirements Analysis', 'preferred', 4)],
      },
      {
        title: 'Business Consultant',
        category: 'Business',
        description: 'Diagnoses operational bottlenecks and delivers structured client recommendations.',
        requirements: [req('Requirements Analysis', 'required', 4), req('Communication', 'required', 5), req('Excel', 'required', 4), req('Project Management', 'preferred', 4)],
      },
      {
        title: 'Strategy Analyst',
        category: 'Business',
        description: 'Synthesizes competitive benchmarks and financial models to guide strategic bets.',
        requirements: [req('Excel', 'required', 5), req('Financial Modeling', 'preferred', 4), req('SQL', 'preferred', 3), req('Communication', 'required', 4)],
      },
      {
        title: 'Operations Analyst',
        category: 'Business',
        description: 'Optimizes supply chain, service SLAs and internal workflow throughput.',
        requirements: [req('Excel', 'required', 5), req('SQL', 'required', 4), req('Data Visualization', 'preferred', 4), req('Problem Solving', 'required', 4)],
      },
      {
        title: 'Process Improvement Analyst',
        category: 'Business',
        description: 'Maps current-state workflows and eliminates manual handoffs and defects.',
        requirements: [req('Requirements Analysis', 'required', 5), req('Project Management', 'required', 4), req('Excel', 'required', 4), req('Communication', 'required', 4)],
      },
      {
        title: 'Technology Consultant',
        category: 'Business',
        description: 'Aligns cloud, ERP and software architecture investments with client objectives.',
        requirements: [req('Requirements Analysis', 'required', 4), req('Enterprise Architecture', 'preferred', 4), req('SAP', 'preferred', 3), req('Communication', 'required', 5)],
      },
      {
        title: 'Enterprise Analyst',
        category: 'Business',
        description: 'Bridges enterprise systems (ERP/CRM) with cross-department reporting needs.',
        requirements: [req('SAP', 'preferred', 4), req('SQL', 'required', 4), req('Requirements Analysis', 'required', 5), req('Excel', 'required', 4)],
      },
      {
        title: 'Project Management Analyst',
        category: 'Business',
        description: 'Tracks project schedules, risks, budgets and agile delivery metrics.',
        requirements: [req('Project Management', 'required', 5), req('Agile', 'required', 4), req('Jira', 'preferred', 4), req('Communication', 'required', 4), req('Excel', 'preferred', 3)],
      },
      {
        title: 'Enterprise Architect',
        category: 'Architecture',
        description: 'Aligns multi-system technical architecture, governance and modernization strategy.',
        experienceLevel: 'Senior / Lead',
        requirements: [req('Enterprise Architecture', 'required', 5), req('AWS', 'required', 4), req('REST APIs', 'required', 4), req('Network Security', 'preferred', 4), req('Communication', 'required', 4)],
      },
    ],
  },
  {
    slug: 'finance-fintech',
    name: 'Finance & Fintech',
    description: 'Quantitative finance, trading platforms, and financial intelligence.',
    specializations: ['Algorithmic Trading', 'Risk Analytics', 'Payment Gateways', 'Blockchain & Smart Contracts'],
    roles: [
      {
        title: 'Financial Analyst',
        category: 'Finance',
        description: 'Analyses financial statements, forecasts performance and builds models.',
        requirements: [req('Financial Modeling', 'required', 5), req('Excel', 'required', 5), req('SQL', 'preferred', 4), req('Communication', 'required', 4), req('Power BI', 'preferred', 3)],
      },
      {
        title: 'Quantitative Analyst',
        category: 'Finance',
        description: 'Develops statistical and stochastic models for pricing, risk and trading.',
        requirements: [req('Python', 'required', 5), req('Statistics', 'required', 5), req('SQL', 'required', 4), req('NumPy', 'required', 4), req('Financial Modeling', 'required', 4)],
      },
      {
        title: 'Fintech Software Engineer',
        category: 'Finance',
        description: 'Builds reliable payment rails, ledger APIs and compliant financial applications.',
        requirements: [req('Java', 'preferred', 4), req('Node.js', 'preferred', 4), req('PostgreSQL', 'required', 5), req('REST APIs', 'required', 5), req('Network Security', 'preferred', 4)],
      },
      {
        title: 'Risk Analyst',
        category: 'Finance',
        description: 'Quantifies credit, market and operational risk exposures using statistical tools.',
        requirements: [req('Statistics', 'required', 5), req('SQL', 'required', 4), req('Excel', 'required', 4), req('Financial Modeling', 'required', 4), req('Python', 'preferred', 3), req('SAS', 'preferred', 4)],
      },
      {
        title: 'Investment Analyst',
        category: 'Finance',
        description: 'Evaluates equity/fixed-income fundamentals, valuations and portfolio allocations.',
        requirements: [req('Financial Modeling', 'required', 5), req('Excel', 'required', 5), req('Data Visualization', 'preferred', 3), req('Communication', 'required', 4)],
      },
      {
        title: 'Financial Data Analyst',
        category: 'Finance',
        description: 'Queries ledger warehouses and builds executive financial reporting dashboards.',
        requirements: [req('SQL', 'required', 5), req('Power BI', 'required', 4), req('Excel', 'required', 5), req('Python', 'preferred', 3), req('Financial Modeling', 'preferred', 4), req('Data Warehousing', 'required', 4)],
      },
      {
        title: 'Algorithmic Trading Developer',
        category: 'Finance',
        description: 'Implements low-latency market data ingestion and backtesting engines.',
        requirements: [req('C++', 'required', 5), req('Python', 'required', 4), req('Data Structures and Algorithms', 'required', 5), req('Statistics', 'preferred', 4), req('Linux', 'required', 4)],
      },
      {
        title: 'Fraud Detection Analyst',
        category: 'Finance',
        description: 'Detects anomalous transaction patterns using SQL rules and ML classifiers.',
        requirements: [req('SQL', 'required', 5), req('Python', 'required', 4), req('Machine Learning', 'preferred', 4), req('Statistics', 'required', 4)],
      },
      {
        title: 'Financial Systems Analyst',
        category: 'Finance',
        description: 'Configures and integrates enterprise accounting, ERP and treasury platforms.',
        requirements: [req('SAP', 'preferred', 4), req('SQL', 'required', 4), req('Excel', 'required', 4), req('Requirements Analysis', 'required', 4)],
      },
      {
        title: 'Blockchain Developer',
        category: 'Finance',
        description: 'Develops, audits and integrates smart contracts and decentralized Web3 protocols.',
        requirements: [req('Blockchain', 'required', 5), req('Solidity', 'required', 5), req('JavaScript', 'required', 4), req('TypeScript', 'preferred', 4), req('Git', 'required', 3)],
      },
    ],
  },
  {
    slug: 'research-academia',
    name: 'Research & Academia',
    description: 'Applied scientific research, paper publishing, and R&D.',
    specializations: ['Deep Learning Papers', 'Algorithm Complexity', 'Experimental Design', 'Data Visualization'],
    roles: [
      {
        title: 'AI Research Scientist',
        category: 'Research',
        description: 'Investigates novel ML architectures, conducts reproducible experiments and publishes.',
        requirements: [req('Python', 'required', 5), req('Machine Learning', 'required', 5), req('Deep Learning', 'required', 5), req('PyTorch', 'required', 5), req('Communication', 'preferred', 3)],
      },
      {
        title: 'Research Assistant',
        category: 'Research',
        description: 'Supports faculty/lab experiments, literature reviews, datasets and evaluations.',
        experienceLevel: 'Entry-Level / Graduate',
        requirements: [req('Python', 'required', 4), req('Statistics', 'required', 4), req('Pandas', 'preferred', 4), req('Communication', 'required', 4), req('Git', 'preferred', 3)],
      },
      {
        title: 'Research Scientist',
        category: 'Research',
        description: 'Leads applied R&D studies, hypothesis testing and peer-reviewed publications.',
        requirements: [req('Python', 'required', 5), req('Statistics', 'required', 5), req('Machine Learning', 'preferred', 4), req('Communication', 'required', 4)],
      },
      {
        title: 'Applied Research Engineer',
        category: 'Research',
        description: 'Translates research prototypes into benchmarked, production-ready software.',
        requirements: [req('Python', 'required', 5), req('PyTorch', 'required', 4), req('Data Structures and Algorithms', 'required', 4), req('Docker', 'preferred', 3), req('Git', 'required', 4)],
      },
      {
        title: 'Research Analyst',
        category: 'Research',
        description: 'Collects, cleans and statistically analyzes quantitative and qualitative study data.',
        requirements: [req('Statistics', 'required', 5), req('Excel', 'required', 4), req('SQL', 'preferred', 4), req('Data Visualization', 'required', 4), req('Communication', 'required', 4)],
      },
      {
        title: 'Academic Researcher',
        category: 'Research',
        description: 'Designs funded university research projects, benchmarks and scholarly manuscripts.',
        requirements: [req('Statistics', 'required', 5), req('Python', 'required', 4), req('Communication', 'required', 5), req('Problem Solving', 'required', 4)],
      },
      {
        title: 'Scientific Software Engineer',
        category: 'Research',
        description: 'Builds high-performance numerical simulations and reproducible research tools.',
        requirements: [req('Python', 'required', 5), req('C++', 'preferred', 4), req('NumPy', 'required', 5), req('Linux', 'required', 4), req('Git', 'required', 4)],
      },
      {
        title: 'Computational Researcher',
        category: 'Research',
        description: 'Models complex physical, biological or algorithmic systems computationally.',
        requirements: [req('Python', 'required', 5), req('NumPy', 'required', 4), req('Statistics', 'required', 4), req('Data Structures and Algorithms', 'required', 4)],
      },
      {
        title: 'Research Data Scientist',
        category: 'Research',
        description: 'Designs controlled experiments and statistical ML pipelines for R&D teams.',
        requirements: [req('Python', 'required', 5), req('Statistics', 'required', 5), req('Machine Learning', 'required', 4), req('Pandas', 'required', 4), req('SQL', 'preferred', 3)],
      },
      {
        title: 'R&D Engineer',
        category: 'Research',
        description: 'Prototypes next-generation algorithms, hardware/software systems and proofs of concept.',
        requirements: [req('Python', 'required', 4), req('C++', 'preferred', 4), req('Problem Solving', 'required', 5), req('Testing', 'preferred', 3), req('Git', 'required', 3)],
      },
    ],
  },
  {
    slug: 'digital-marketing',
    name: 'Digital Marketing & Analytics',
    description: 'Web analytics, search optimization, paid search, and campaign reporting.',
    specializations: ['Google Analytics', 'SEO', 'Google Ads', 'Google Tag Manager', 'Campaign Reporting'],
    roles: [
      {
        title: 'Digital Marketing Analyst',
        category: 'Marketing',
        description: 'Measures campaign performance, search visibility and conversion funnels.',
        requirements: [req('Google Analytics', 'required', 5), req('SEO', 'required', 4), req('Google Ads', 'preferred', 4), req('Excel', 'required', 4), req('Data Visualization', 'preferred', 3)],
      },
      {
        title: 'SEO Analyst',
        category: 'Marketing',
        description: 'Audits technical SEO, search rankings, schema markup and organic traffic growth.',
        requirements: [req('SEO', 'required', 5), req('Google Analytics', 'required', 5), req('HTML', 'preferred', 3), req('Excel', 'required', 4), req('Communication', 'preferred', 3)],
      },
      {
        title: 'SEM Specialist',
        category: 'Marketing',
        description: 'Manages paid search bidding, ad copy experiments and ROAS optimization.',
        requirements: [req('Google Ads', 'required', 5), req('Google Analytics', 'required', 4), req('SEO', 'preferred', 3), req('Excel', 'required', 4), req('Statistics', 'preferred', 4), req('SQL', 'supporting', 3)],
      },
      {
        title: 'Performance Marketing Analyst',
        category: 'Marketing',
        description: 'Optimizes paid acquisition channels using attribution and CAC/LTV metrics.',
        requirements: [req('Google Ads', 'required', 5), req('Google Analytics', 'required', 5), req('Excel', 'required', 4), req('SQL', 'supporting', 3), req('Data Visualization', 'preferred', 4)],
      },
      {
        title: 'Marketing Data Analyst',
        category: 'Marketing',
        description: 'Connects CRM, ad spend and web telemetry in SQL/BI dashboards.',
        requirements: [req('SQL', 'required', 4), req('Google Analytics', 'required', 5), req('Power BI', 'preferred', 4), req('Excel', 'required', 4), req('Data Visualization', 'required', 4)],
      },
      {
        title: 'Growth Analyst',
        category: 'Marketing',
        description: 'Runs acquisition and retention experiments across product and marketing funnels.',
        requirements: [req('Google Analytics', 'required', 5), req('SQL', 'preferred', 4), req('Statistics', 'preferred', 4), req('Excel', 'required', 4)],
      },
      {
        title: 'Marketing Automation Specialist',
        category: 'Marketing',
        description: 'Configures tag managers, lifecycle triggers and multi-channel attribution events.',
        requirements: [req('Google Tag Manager', 'required', 5), req('Google Analytics', 'required', 4), req('HTML', 'preferred', 3), req('JavaScript', 'supporting', 3)],
      },
      {
        title: 'Web Analytics Specialist',
        category: 'Marketing',
        description: 'Implements event tracking schemas, GA4 conversions and tag governance.',
        requirements: [req('Google Analytics', 'required', 5), req('Google Tag Manager', 'required', 5), req('JavaScript', 'preferred', 3), req('Data Visualization', 'preferred', 3)],
      },
      {
        title: 'Content Strategist',
        category: 'Marketing',
        description: 'Plans editorial calendars and search-aligned content backed by analytics.',
        requirements: [req('SEO', 'required', 5), req('Communication', 'required', 5), req('Google Analytics', 'preferred', 4), req('WordPress', 'supporting', 3), req('HTML', 'preferred', 3)],
      },
      {
        title: 'Campaign Analytics Specialist',
        category: 'Marketing',
        description: 'Evaluates multi-channel campaign lift, pacing and audience segmentation.',
        requirements: [req('Google Analytics', 'required', 5), req('Google Ads', 'required', 4), req('Excel', 'required', 4), req('Tableau', 'preferred', 3)],
      },
    ],
  },
  {
    slug: 'embedded-electronics',
    name: 'Electronics & Embedded Systems',
    description: 'Firmware, microcontrollers, real-time systems, and hardware description.',
    specializations: ['C & C++ Firmware', 'Microcontrollers', 'RTOS', 'Verilog / VHDL'],
    roles: [
      {
        title: 'Embedded Systems Engineer',
        category: 'Hardware & Embedded',
        description: 'Designs and programs microcontroller and real-time embedded software.',
        requirements: [req('C', 'required', 5), req('C++', 'preferred', 4), req('Microcontrollers', 'required', 5), req('RTOS', 'required', 4), req('Embedded Systems', 'required', 5), req('Git', 'preferred', 3)],
      },
      {
        title: 'Firmware Engineer',
        category: 'Hardware & Embedded',
        description: 'Writes bare-metal and RTOS device drivers, bootloaders and board support packages.',
        requirements: [req('C', 'required', 5), req('Embedded Systems', 'required', 5), req('Microcontrollers', 'required', 5), req('RTOS', 'required', 4), req('Git', 'required', 3)],
      },
      {
        title: 'IoT Solutions Engineer',
        category: 'Hardware & Embedded',
        description: 'Connects embedded sensors, edge gateways and cloud telemetry pipelines.',
        requirements: [req('IoT', 'required', 5), req('Embedded Systems', 'required', 5), req('Python', 'preferred', 4), req('Linux', 'preferred', 4), req('Networking', 'preferred', 3)],
      },
      {
        title: 'Electronics Design Engineer',
        category: 'Hardware & Embedded',
        description: 'Designs electronic subsystems, microcontroller interfaces and hardware validation.',
        requirements: [req('Microcontrollers', 'required', 5), req('Embedded Systems', 'required', 4), req('C', 'preferred', 4), req('Testing', 'preferred', 3)],
      },
      {
        title: 'Hardware Design Engineer',
        category: 'Hardware & Embedded',
        description: 'Develops digital logic, RTL modules and hardware verification testbenches.',
        requirements: [req('Verilog', 'required', 5), req('VHDL', 'preferred', 4), req('C', 'preferred', 3), req('Embedded Systems', 'preferred', 4)],
      },
      {
        title: 'Robotics Engineer',
        category: 'Hardware & Embedded',
        description: 'Integrates embedded actuators, control loops, sensors and perception software.',
        requirements: [req('C++', 'required', 5), req('Python', 'required', 4), req('Linux', 'required', 4), req('Embedded Systems', 'required', 4), req('Computer Vision', 'preferred', 3)],
      },
      {
        title: 'VLSI Design Engineer',
        category: 'Hardware & Embedded',
        description: 'Designs and verifies RTL digital integrated circuits using HDL toolchains.',
        requirements: [req('Verilog', 'required', 5), req('VHDL', 'required', 4), req('Linux', 'preferred', 4), req('Python', 'supporting', 3)],
      },
      {
        title: 'FPGA Engineer',
        category: 'Hardware & Embedded',
        description: 'Implements real-time signal processing and custom accelerators on FPGA fabric.',
        requirements: [req('Verilog', 'required', 5), req('VHDL', 'required', 5), req('C', 'preferred', 4), req('Embedded Systems', 'preferred', 4)],
      },
      {
        title: 'Embedded Linux Engineer',
        category: 'Hardware & Embedded',
        description: 'Customizes Linux kernels, device trees and root filesystems for edge hardware.',
        requirements: [req('Linux', 'required', 5), req('C', 'required', 5), req('C++', 'preferred', 4), req('Embedded Systems', 'required', 5), req('Git', 'required', 3)],
      },
      {
        title: 'Real-Time Systems Engineer',
        category: 'Hardware & Embedded',
        description: 'Engineers deterministic scheduling, interrupt handling and safety-critical RTOS apps.',
        requirements: [req('RTOS', 'required', 5), req('C', 'required', 5), req('C++', 'preferred', 4), req('Embedded Systems', 'required', 5), req('System Design', 'required', 4), req('Testing', 'preferred', 4)],
      },
    ],
  },
  {
    slug: 'healthcare-informatics',
    name: 'Healthcare Informatics',
    description: 'Electronic health records, health data standards, and clinical data analysis.',
    specializations: ['EHR Systems', 'HL7 & FHIR', 'Clinical Data Analysis', 'Health Data Privacy'],
    roles: [
      {
        title: 'Health Informatics Specialist',
        category: 'Healthcare',
        description: 'Connects clinical workflows, EHR systems and data standards to improve care.',
        requirements: [req('EHR Systems', 'required', 5), req('Healthcare Data Standards', 'required', 5), req('SQL', 'required', 4), req('Communication', 'required', 4)],
      },
      {
        title: 'Healthcare Data Analyst',
        category: 'Healthcare',
        description: 'Analyzes clinical outcomes, utilization trends and hospital quality metrics.',
        requirements: [req('SQL', 'required', 5), req('Excel', 'required', 4), req('Statistics', 'required', 5), req('ETL', 'preferred', 4), req('Data Visualization', 'required', 4), req('Power BI', 'preferred', 4), req('EHR Systems', 'preferred', 3)],
      },
      {
        title: 'Clinical Data Analyst',
        category: 'Healthcare',
        description: 'Validates clinical trial and patient registry datasets for compliance and insights.',
        requirements: [req('SQL', 'required', 5), req('SAS', 'preferred', 4), req('Statistics', 'required', 4), req('Excel', 'required', 4), req('Healthcare Data Standards', 'preferred', 3)],
      },
      {
        title: 'Healthcare Software Engineer',
        category: 'Healthcare',
        description: 'Builds interoperable patient portals, clinical APIs and HIPAA-conscious apps.',
        requirements: [req('Python', 'preferred', 4), req('TypeScript', 'preferred', 4), req('REST APIs', 'required', 4), req('Healthcare Data Standards', 'required', 4), req('PostgreSQL', 'preferred', 4)],
      },
      {
        title: 'EHR Integration Specialist',
        category: 'Healthcare',
        description: 'Implements HL7/FHIR interfaces and data mappings across clinical EHR platforms.',
        requirements: [req('EHR Systems', 'required', 5), req('Healthcare Data Standards', 'required', 5), req('REST APIs', 'required', 4), req('SQL', 'required', 4), req('PostgreSQL', 'preferred', 4)],
      },
      {
        title: 'Clinical Systems Analyst',
        category: 'Healthcare',
        description: 'Configures hospital EHR modules, order sets and clinical decision workflows.',
        requirements: [req('EHR Systems', 'required', 5), req('Requirements Analysis', 'required', 4), req('Communication', 'required', 4), req('SQL', 'preferred', 3)],
      },
      {
        title: 'Healthcare BI Analyst',
        category: 'Healthcare',
        description: 'Builds Power BI / Tableau dashboards for clinical operations and revenue cycles.',
        requirements: [req('SQL', 'required', 5), req('Power BI', 'required', 4), req('Tableau', 'preferred', 3), req('EHR Systems', 'preferred', 4), req('Data Visualization', 'required', 4)],
      },
      {
        title: 'Medical Data Engineer',
        category: 'Healthcare',
        description: 'Constructs compliant clinical ETL pipelines normalizing FHIR and EHR extracts.',
        requirements: [req('Python', 'required', 4), req('SQL', 'required', 5), req('ETL', 'required', 4), req('Healthcare Data Standards', 'required', 4), req('Data Warehousing', 'preferred', 4)],
      },
      {
        title: 'Health Information Systems Analyst',
        category: 'Healthcare',
        description: 'Maintains clinical data governance, interoperability standards and audit readiness.',
        requirements: [req('Healthcare Data Standards', 'required', 5), req('EHR Systems', 'required', 4), req('Requirements Analysis', 'required', 4), req('SQL', 'preferred', 3)],
      },
      {
        title: 'Clinical Research Data Analyst',
        category: 'Healthcare',
        description: 'Prepares statistical summaries and longitudinal cohort tables for clinical studies.',
        requirements: [req('Statistics', 'required', 5), req('SAS', 'preferred', 4), req('SQL', 'required', 4), req('Python', 'preferred', 3), req('Excel', 'required', 4)],
      },
    ],
  },
];

export const ALL_EXPANDED_CAREERS: TaxonomyCareer[] = EXPANDED_DOMAIN_CATALOGUE.flatMap(dom =>
  dom.roles.map(role => ({
    title: role.title,
    category: role.category,
    domain: dom.name,
    description: role.description,
    experienceLevel: role.experienceLevel || 'All Levels',
    specializations: role.specializations || dom.specializations.slice(0, 3),
    roadmapCategories: role.roadmapCategories || [dom.name],
    requirements: role.requirements,
    similar: (role.similarTitles || []).map(title => ({ title, score: 75 })),
  }))
);
