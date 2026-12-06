import type { Project } from '@/app/page';

interface ProjectCardProps {
  project: Project;
}

export function ProjectCard({ project }: ProjectCardProps) {
  const hasScreenshot = project.screenshots?.desktop;

  return (
    <article className="project-card">
      {project.featured && <span className="featured-badge">Featured</span>}

      {hasScreenshot ? (
        <img
          src={project.screenshots!.desktop}
          alt={`${project.name} screenshot`}
          className="project-card-image"
          loading="lazy"
        />
      ) : (
        <div className="project-card-image-placeholder">No screenshot</div>
      )}

      <div className="project-card-content">
        <h2 className="project-card-title">
          <a href={project.url} target="_blank" rel="noopener noreferrer">
            {project.name}
          </a>
        </h2>

        {project.summary && (
          <p className="project-card-summary">{project.summary}</p>
        )}

        {project.stack.length > 0 && (
          <div className="project-card-stack">
            {project.stack.slice(0, 6).map((tech) => (
              <span key={tech} className="project-card-tag">
                {tech}
              </span>
            ))}
            {project.stack.length > 6 && (
              <span className="project-card-tag">+{project.stack.length - 6} more</span>
            )}
          </div>
        )}

        <div className="project-card-links">
          {project.liveUrl && (
            <a href={project.liveUrl} target="_blank" rel="noopener noreferrer" className="project-card-link">
              Live Demo
            </a>
          )}
          <a href={project.url} target="_blank" rel="noopener noreferrer" className="project-card-link">
            GitHub
          </a>
        </div>
      </div>
    </article>
  );
}