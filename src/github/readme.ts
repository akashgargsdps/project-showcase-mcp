import { github } from './client';

// Strip badges, HTML, and extract first meaningful paragraph
export function extractSummary(readmeContent: string): string {
  if (!readmeContent || readmeContent.trim().length === 0) {
    return '';
  }

  let content = readmeContent;

  // Remove badge markdown: [text](url) and ![text](url)
  content = content.replace(/\[.*?\]\(.*?\)/g, '');
  content = content.replace(/!\[.*?\]\(.*?\)/g, '');

  // Remove HTML tags
  content = content.replace(/<[^>]*>/g, '');

  // Remove markdown code blocks
  content = content.replace(/```[\s\S]*?```/g, '');

  // Remove inline code
  content = content.replace(/`[^`]*`/g, '');

  // Remove hyperlink syntax but keep text: [text](url) → text
  content = content.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');

  // Remove markdown headers
  content = content.replace(/^#+\s.*$/gm, '');

  // Remove list items
  content = content.replace(/^[\s]*[-*+]\s.*$/gm, '');

  // Collapse multiple spaces/newlines into single spaces
  content = content.replace(/\s+/g, ' ');

  // Trim
  content = content.trim();

  // If nothing left, return empty string
  if (content.length === 0) {
    return '';
  }

  // Extract first "meaningful" sentence(s)
  // A meaningful sentence has at least 10 chars
  const sentences = content.split('.').filter(s => s.trim().length >= 10);

  // Filter out noise words at the start
  const noiseStarts = ['readme', 'introduction', 'about', 'project', 'this'];
  const filtered = sentences.filter(s => {
    const firstWord = s.trim().split(' ')[0].toLowerCase();
    return !noiseStarts.includes(firstWord);
  });

  // Take first 2-3 meaningful sentences
  const result = filtered.slice(0, 3);

  // Join and ensure we have at least 2 sentences
  let output = result.join('. ');
  output = output.trim() + '.';

  // If we ended up with too few sentences, fall back to first paragraph
  if (result.length < 2) {
    // Try to find first paragraph (text before first double newline or first line)
    const paragraphs = content.split('\n\n')[0];
    const firstParagraph = paragraphs?.split('\n')[0] || content;
    output = firstParagraph.trim();
    if (output.length > 0) {
      // Ensure it ends with a period
      if (!output.endsWith('.')) output += '.';
    }
  }

  return output;
}

// Fetch README from GitHub
export async function fetchRepoReadme(
  owner: string,
  repo: string,
  ref: string = 'main'
): Promise<string | null> {
  try {
    const { data } = await github.repos.getReadme({
      owner,
      repo,
      ref,
    });
    // The readme content is base64-encoded in data.content
    if (data.content) {
      const b64 = typeof data.content === 'string' ? data.content : Buffer.from(data.content).toString('base64');
      return b64;
    }
    return null;
  } catch {
    // README might not exist (e.g., empty repo)
    return null;
  }
}

// Fetch README as HTML/text string
export async function fetchReadmeAsText(
  owner: string,
  repo: string
): Promise<string | null> {
  try {
    const { data } = await github.repos.getReadme({
      owner,
      repo,
    });
    // data.content may be base64
    if (data.content) {
      const b64 = typeof data.content === 'string' ? data.content : Buffer.from(data.content).toString('base64');
      return b64;
    }
    return null;
  } catch {
    return null;
  }
}