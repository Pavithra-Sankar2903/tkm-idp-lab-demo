/** Golden-path templates from the NH44 mockup. */
export type OnboardingTemplate = {
  id: string;
  name: string;
  stackLabel: string;
  summary: string;
  includes: string[];
};

export const TEMPLATES: OnboardingTemplate[] = [
  {
    id: 'java-spring-react',
    name: 'Java · Spring Boot · React',
    stackLabel: 'Java, Spring Boot, React',
    summary: 'Containerized Spring Boot API and React UI on EKS.',
    includes: [
      'Spring Boot service',
      'React client',
      'Dockerfile',
      'GitHub Actions CI',
      'CodeQL',
      'Terraform',
      'Argo CD application',
      'OpenTelemetry values',
      'catalog-info.yaml',
    ],
  },
  {
    id: 'mern',
    name: 'MERN',
    stackLabel: 'MERN, MongoDB',
    summary: 'MongoDB, Express, React, and Node on EKS.',
    includes: [
      'Express API',
      'React client',
      'Dockerfile',
      'GitHub Actions CI',
      'CodeQL',
      'Terraform',
      'Argo CD application',
      'OpenTelemetry values',
      'catalog-info.yaml',
    ],
  },
  {
    id: 'fastapi-react',
    name: 'Python · FastAPI · React',
    stackLabel: 'Python, FastAPI, React',
    summary: 'FastAPI service and React UI on EKS.',
    includes: [
      'FastAPI service',
      'React client',
      'Dockerfile',
      'GitHub Actions CI',
      'CodeQL',
      'Terraform',
      'Argo CD application',
      'OpenTelemetry values',
      'catalog-info.yaml',
    ],
  },
  {
    id: 'next-react',
    name: 'Node.js · Next.js · React',
    stackLabel: 'Next.js, React',
    summary: 'Next.js application on EKS with the standard delivery path.',
    includes: [
      'Next.js app',
      'Dockerfile',
      'GitHub Actions CI',
      'CodeQL',
      'Terraform',
      'Argo CD application',
      'OpenTelemetry values',
      'catalog-info.yaml',
    ],
  },
];

export const DOMAINS = ['AIDD', 'NH44', 'Platform', 'Shared Services'];

/** branch and jira are optional; branch defaults to the repository default. */
export const BULK_CSV_SAMPLE = `name,description,repo,domain,owner,tags,branch,jira
sample-api,Sample API service,https://github.com/tkm-main-org/sample-api,NH44,group:default/admins,eks;api,main,
sample-ui,Sample UI service,https://github.com/tkm-main-org/sample-ui,NH44,group:default/admins,react;ui,main,
`;
