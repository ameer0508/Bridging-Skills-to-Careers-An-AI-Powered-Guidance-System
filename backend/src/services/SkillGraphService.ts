import mongoose from 'mongoose';
import { SkillRelationship } from '../models/SkillRelationship.js';
import { UserSkill } from '../models/UserSkill.js';
import { CareerRequirement } from '../models/CareerRequirement.js';
import type { ISkill } from '../models/Skill.js';
import { resolveTargetCareer } from '../utils/targetCareerResolver.js';

export interface GraphEdge {
  source: string;
  target: string;
  type: string;
  explanation: string;
}

const CURATED_SKILL_RELATIONSHIPS: GraphEdge[] = [
  // AI & Machine Learning / Data Science
  { source: 'Python', target: 'Machine Learning', type: 'prerequisite', explanation: 'Python is the primary programming foundation for ML model development.' },
  { source: 'Statistics', target: 'Machine Learning', type: 'prerequisite', explanation: 'Statistical inference and probability underpin ML algorithms and evaluation.' },
  { source: 'Python', target: 'Pandas', type: 'prerequisite', explanation: 'Pandas builds on Python syntax for tabular data manipulation.' },
  { source: 'Python', target: 'NumPy', type: 'prerequisite', explanation: 'NumPy provides vectorized numerical computing in Python.' },
  { source: 'Pandas', target: 'Data Visualization', type: 'enables', explanation: 'Clean DataFrames feed directly into charts and exploratory visual analysis.' },
  { source: 'Machine Learning', target: 'Deep Learning', type: 'prerequisite', explanation: 'Classical ML concepts prepare you for neural network architectures.' },
  { source: 'Machine Learning', target: 'scikit-learn', type: 'enables', explanation: 'scikit-learn implements classical supervised and unsupervised ML workflows.' },
  { source: 'Deep Learning', target: 'PyTorch', type: 'enables', explanation: 'PyTorch is a primary deep learning framework for training neural networks.' },
  { source: 'Deep Learning', target: 'TensorFlow', type: 'enables', explanation: 'TensorFlow supports end-to-end deep learning training and deployment.' },
  { source: 'Deep Learning', target: 'NLP', type: 'enables', explanation: 'Modern NLP transformers rely on deep neural network foundations.' },
  { source: 'Deep Learning', target: 'Computer Vision', type: 'enables', explanation: 'Convolutional and vision transformer models build on deep learning.' },
  { source: 'NLP', target: 'LLMs', type: 'prerequisite', explanation: 'Large language models extend foundational NLP tokenization and sequence modeling.' },
  { source: 'LLMs', target: 'Prompt Engineering', type: 'enables', explanation: 'Understanding LLM behavior enables reliable prompt design and guardrails.' },
  { source: 'LLMs', target: 'LangChain', type: 'enables', explanation: 'LangChain orchestrates LLM chains, tools, and retrieval pipelines.' },

  // Data Engineering & Analytics
  { source: 'SQL', target: 'PostgreSQL', type: 'enables', explanation: 'Core SQL querying applies directly to PostgreSQL administration and modeling.' },
  { source: 'SQL', target: 'Data Modeling', type: 'prerequisite', explanation: 'Relational query fluency supports normalized and dimensional schema design.' },
  { source: 'Data Modeling', target: 'Data Warehousing', type: 'prerequisite', explanation: 'Star and snowflake schemas form the core of analytical data warehouses.' },
  { source: 'SQL', target: 'ETL', type: 'prerequisite', explanation: 'SQL transformations drive extract-transform-load pipelines.' },
  { source: 'ETL', target: 'Airflow', type: 'enables', explanation: 'Airflow schedules and monitors multi-step ETL workflows.' },
  { source: 'SQL', target: 'Power BI', type: 'enables', explanation: 'SQL datasets and KPIs power interactive Power BI dashboards.' },
  { source: 'SQL', target: 'Tableau', type: 'enables', explanation: 'Relational extracts feed Tableau analytical workbooks.' },

  // Cloud & DevOps
  { source: 'Linux', target: 'Networking', type: 'related', explanation: 'Linux network stacks, DNS, and routing underpin cloud infrastructure.' },
  { source: 'Linux', target: 'Docker', type: 'prerequisite', explanation: 'Containers rely on Linux namespaces, cgroups, and shell administration.' },
  { source: 'Networking', target: 'Docker', type: 'prerequisite', explanation: 'Container bridges, ports, and service discovery require networking fundamentals.' },
  { source: 'Docker', target: 'Kubernetes', type: 'prerequisite', explanation: 'Kubernetes orchestrates containerized workloads packaged with Docker.' },
  { source: 'Kubernetes', target: 'Terraform', type: 'related', explanation: 'Terraform provisions cloud clusters and infrastructure around Kubernetes.' },
  { source: 'Git', target: 'CI/CD', type: 'prerequisite', explanation: 'Version control branches and commits trigger automated CI/CD pipelines.' },
  { source: 'CI/CD', target: 'Docker', type: 'enables', explanation: 'CI/CD pipelines build, test, and push reproducible container images.' },
  { source: 'AWS', target: 'Kubernetes', type: 'enables', explanation: 'Cloud platforms host managed Kubernetes clusters (EKS) and IAM roles.' },
  { source: 'Kubernetes', target: 'Prometheus', type: 'enables', explanation: 'Prometheus scrapes metrics from Kubernetes pods, nodes, and services.' },
  { source: 'Prometheus', target: 'Grafana', type: 'enables', explanation: 'Grafana visualizes Prometheus time-series metrics and SLO alerts.' },
  { source: 'Site Reliability Engineering', target: 'Prometheus', type: 'enables', explanation: 'SRE observability relies on Prometheus SLI/SLO telemetry.' },

  // Web & Software Engineering
  { source: 'HTML', target: 'CSS', type: 'prerequisite', explanation: 'HTML document structure is styled and laid out using CSS.' },
  { source: 'CSS', target: 'Tailwind CSS', type: 'enables', explanation: 'CSS box-model and flexbox fundamentals make utility styling intuitive.' },
  { source: 'JavaScript', target: 'React', type: 'prerequisite', explanation: 'React components, hooks, and state rely on modern JavaScript.' },
  { source: 'JavaScript', target: 'TypeScript', type: 'prerequisite', explanation: 'TypeScript adds static types on top of JavaScript.' },
  { source: 'TypeScript', target: 'Angular', type: 'prerequisite', explanation: 'Angular applications are authored natively in TypeScript.' },
  { source: 'React', target: 'Next.js', type: 'prerequisite', explanation: 'Next.js extends React with routing and server rendering.' },
  { source: 'JavaScript', target: 'Node.js', type: 'prerequisite', explanation: 'Node.js executes JavaScript on the server.' },
  { source: 'Node.js', target: 'Express.js', type: 'prerequisite', explanation: 'Express.js is a minimalist web API framework on Node.js.' },
  { source: 'Express.js', target: 'REST APIs', type: 'enables', explanation: 'Express routes and middleware implement RESTful HTTP APIs.' },
  { source: 'REST APIs', target: 'Microservices', type: 'enables', explanation: 'Well-defined API contracts enable decoupled microservice architectures.' },
  { source: 'Data Structures and Algorithms', target: 'Problem Solving', type: 'enables', explanation: 'Algorithmic patterns strengthen technical interview and system design reasoning.' },

  // Cybersecurity & Embedded & Mobile
  { source: 'Networking', target: 'Network Security', type: 'prerequisite', explanation: 'Securing traffic requires understanding TCP/IP, ports, and protocols.' },
  { source: 'Network Security', target: 'Penetration Testing', type: 'enables', explanation: 'Security fundamentals guide ethical vulnerability discovery.' },
  { source: 'Penetration Testing', target: 'OWASP', type: 'related', explanation: 'OWASP standards categorize web/API risks tested during assessments.' },
  { source: 'C', target: 'C++', type: 'related', explanation: 'C systems concepts carry into C++ memory and performance programming.' },
  { source: 'C', target: 'Embedded Systems', type: 'prerequisite', explanation: 'Low-level C programming drives firmware and hardware registers.' },
  { source: 'Embedded Systems', target: 'RTOS', type: 'enables', explanation: 'Real-time operating systems schedule concurrent embedded tasks.' },
  { source: 'Embedded Systems', target: 'IoT', type: 'enables', explanation: 'Connected sensors and edge firmware power IoT architectures.' },
  { source: 'Swift', target: 'SwiftUI', type: 'prerequisite', explanation: 'SwiftUI builds declarative iOS interfaces in Swift.' },
  { source: 'React', target: 'React Native', type: 'prerequisite', explanation: 'React component patterns transfer directly to React Native mobile apps.' },
];

class SkillGraphService {
  /**
   * Returns career-aware skill relationship edges merged with persisted SkillRelationship docs,
   * annotated with user evidence scores and active target career requirements.
   */
  public async getCareerAwareGraph(userId: string, requestedCareerId?: string) {
    const uid = new mongoose.Types.ObjectId(userId);
    const [dbRelationships, userSkills, target] = await Promise.all([
      SkillRelationship.find()
        .populate('sourceSkillId', 'canonicalName category')
        .populate('targetSkillId', 'canonicalName category')
        .limit(1000)
        .lean(),
      UserSkill.find({ userId: uid }).populate('skillId', 'canonicalName category').lean(),
      resolveTargetCareer(userId, requestedCareerId),
    ]);

    const edgeMap = new Map<string, GraphEdge>();
    for (const rel of dbRelationships) {
      const src = (rel.sourceSkillId as unknown as ISkill)?.canonicalName;
      const tgt = (rel.targetSkillId as unknown as ISkill)?.canonicalName;
      if (!src || !tgt) continue;
      const key = `${src.toLowerCase()}->${tgt.toLowerCase()}`;
      edgeMap.set(key, {
        source: src,
        target: tgt,
        type: rel.relationshipType || 'related',
        explanation: `${src} connects to ${tgt} (${rel.relationshipType || 'related'}).`,
      });
    }

    for (const edge of CURATED_SKILL_RELATIONSHIPS) {
      const key = `${edge.source.toLowerCase()}->${edge.target.toLowerCase()}`;
      if (!edgeMap.has(key)) {
        edgeMap.set(key, edge);
      }
    }

    const userSkillScores: Record<string, number> = {};
    for (const us of userSkills) {
      const name = (us.skillId as unknown as ISkill)?.canonicalName;
      if (name) {
        userSkillScores[name] = Math.round(us.evidenceScore || 0);
      }
    }

    const careerRequirements = target.careerId
      ? await CareerRequirement.find({ careerId: new mongoose.Types.ObjectId(target.careerId) }).lean()
      : [];

    return {
      edges: Array.from(edgeMap.values()),
      targetCareer: target.title
        ? { id: target.careerId, title: target.title, domain: target.career?.domain || null }
        : null,
      careerSkills: careerRequirements.map(r => r.skillName),
      userSkillScores,
    };
  }
}

export default new SkillGraphService();
