// No import needed - LANGUAGE_MAP is local

// Language name mapping - maps GitHub detected languages to friendly stack names
const LANGUAGE_MAP: Record<string, string> = {
  // Frontend
  typescript: 'TypeScript',
  javascript: 'JavaScript',
  'javascript-react': 'React',
  'javascript-jsx': 'React',
  'javascript-tsx': 'React with TypeScript',
  'javascript-flow': 'React (Flow)',
  'vue': 'Vue',
  'svelte': 'Svelte',
  'angular': 'Angular',
  'html': 'HTML',
  'css': 'CSS',
  'scss': 'SCSS',
  'less': 'LESS',

  // Backend
  python: 'Python',
  'python-fastapi': 'FastAPI',
  'python-django': 'Django',
  'python-flask': 'Flask',
  'java': 'Java',
  'go': 'Go',
  'gofiber': 'Go Fiber',
  'express': 'Express',
  'node': 'Node.js',
  'nestjs': 'NestJS',

  // Systems & Tools
  rust: 'Rust',
  'c++': 'C++',
  c: 'C',
  'c#': 'C#',
  'f#': 'F#',
  php: 'PHP',
  ruby: 'Ruby',
  'ruby-on-rails': 'Ruby on Rails',

  // Data & ML
  'r-language': 'R',
  'julia': 'Julia',
  'scala': 'Scala',
  'mATLAB': 'MATLAB',
  'tf': 'TensorFlow',
  'pytorch': 'PyTorch',

  // DevOps & Infrastructure
  'docker': 'Docker',
  'kubernetes': 'Kubernetes',
  'terraform': 'Terraform',
  'ansible': 'Ansible',
  'aws': 'AWS',
  'azure': 'Azure',
  'gcp': 'GCP',

  // Databases
  'postgresql': 'PostgreSQL',
  'mysql': 'MySQL',
  'mongoDB': 'MongoDB',
  'sqlite': 'SQLite',
};

export { LANGUAGE_MAP };

// Detect stack from a list of GitHub languages
export function detectStack(languages: Record<string, number>): string[] {
  const detected: Set<string> = new Set();

  for (const [langKey] of Object.entries(languages)) {
    const friendly = LANGUAGE_MAP[langKey.toLowerCase()];
    if (friendly) {
      detected.add(friendly);
    } else {
      // Capitalize unknown languages as-is
      detected.add(langKey.charAt(0).toUpperCase() + langKey.slice(1));
    }
  }

  return Array.from(detected);
}

// Map stack detection results to friendly names
export function mapStackToNames(
  detected: string[],
  manifestStack?: string[]
): string[] {
  // Start with what we detected from languages
  const result = new Set(detected);

  // Add manifest overrides if provided
  if (manifestStack && manifestStack.length > 0) {
    for (const item of manifestStack) {
      result.add(item);
    }
  }

  return Array.from(result);
}