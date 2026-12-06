import fs from 'fs';
import path from 'path';
import { ProjectCard } from '@/components/ProjectCard';

interface Project {
  slug: string;
  name: string;
  fullName: string;
  description: string | null;
  summary: string;
  url: string;
  homepage: string | null;
  liveUrl: string | null;
  private: boolean;
  fork: boolean;
  archived: boolean;
  topics: string[];
  stack: string[];
  featured: boolean;
  screenshots: {
    desktop: string | null;
    mobile: string | null;
  };
  languages: Record<string, number>;
  lastUpdated: string;
}

interface PortfolioData {
  generatedAt: string;
  projectCount: number;
  projects: Project[];
}

async function getProjects(): Promise<Project[]> {
  // Try to load from projects.json in the public folder
  const projectsPath = path.join(process.cwd(), 'public', 'projects.json');

  if (fs.existsSync(projectsPath)) {
    try {
      const data = fs.readFileSync(projectsPath, 'utf-8');
      const portfolio: PortfolioData = JSON.parse(data);
      return portfolio.projects;
    } catch (err) {
      console.error('Failed to load projects.json:', err);
    }
  }

  // Return empty array if no projects file
  return [];
}

export default async function HomePage() {
  const projects = await getProjects();

  // Sort: featured first, then by lastUpdated desc
  projects.sort((a, b) => {
    if (a.featured !== b.featured) return b.featured ? 1 : -1;
    return new Date(b.lastUpdated).getTime() - new Date(a.lastUpdated).getTime();
  });

  return (
    <main className="container">
      <header className="header">
        <h1>Developer Portfolio</h1>
        <p>Projects automatically synced from GitHub via MCP</p>
      </header>

      {projects.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '3rem', color: 'rgb(var(--muted))' }}>
          <p>No projects found.</p>
          <p>Run <code>npm run export</code> in the MCP server to generate projects.json</p>
        </div>
      ) : (
        <div className="projects-grid">
          {projects.map((project) => (
            <ProjectCard key={project.slug} project={project} />
          ))}
        </div>
      )}
    </main>
  );
}