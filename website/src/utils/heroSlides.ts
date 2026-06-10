import fs from 'fs';
import path from 'path';

export interface Slide {
    imageUrl: string;
    title: string;
    subtitle: string;
}

const SUPPORTED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg'];

// Default beautiful SVG gradient patterns
const DEFAULT_SVGS = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="100%" height="100%">
        <defs>
            <linearGradient id="g1" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#1B2B4B" />
                <stop offset="50%" stop-color="#182A52" />
                <stop offset="100%" stop-color="#103F54" />
            </linearGradient>
        </defs>
        <rect width="100%" height="100%" fill="url(#g1)" />
        <circle cx="200" cy="150" r="280" fill="#F5A623" opacity="0.06" />
        <circle cx="650" cy="450" r="200" fill="#2DBD8F" opacity="0.06" />
        <path d="M-100,500 L900,-100" stroke="white" stroke-width="1" opacity="0.04" />
        <path d="M-100,600 L900,0" stroke="white" stroke-width="1.5" opacity="0.02" />
    </svg>`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="100%" height="100%">
        <defs>
            <linearGradient id="g2" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#0F5132" />
                <stop offset="50%" stop-color="#198754" />
                <stop offset="100%" stop-color="#0D6EFD" />
            </linearGradient>
        </defs>
        <rect width="100%" height="100%" fill="url(#g2)" />
        <circle cx="100" cy="400" r="250" fill="#F5A623" opacity="0.07" />
        <circle cx="700" cy="100" r="300" fill="white" opacity="0.05" />
    </svg>`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="100%" height="100%">
        <defs>
            <linearGradient id="g3" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#2B4080" />
                <stop offset="50%" stop-color="#4C1D95" />
                <stop offset="100%" stop-color="#7000FF" />
            </linearGradient>
        </defs>
        <rect width="100%" height="100%" fill="url(#g3)" />
        <circle cx="400" cy="300" r="350" fill="#2DBD8F" opacity="0.05" />
        <circle cx="800" cy="600" r="200" fill="#F5A623" opacity="0.06" />
    </svg>`
];

const DEFAULT_TEXTS = [
    "Need Help at Home? | Book Verified Experts Instantly.",
    "Top Rated Professionals | Vetted, trained, and background-checked for your safety.",
    "Book in 60 Seconds | Enjoy seamless, secure payments and a service guarantee."
];

export function getHeroSlides(): Slide[] {
    const dirPath = path.join(process.cwd(), 'public', 'hero-slides');
    const textsFilePath = path.join(dirPath, 'texts.txt');

    try {
        // 1. Create directory if it doesn't exist
        if (!fs.existsSync(dirPath)) {
            fs.mkdirSync(dirPath, { recursive: true });
        }

        // 2. Scan folder for existing files
        const allFiles = fs.readdirSync(dirPath);
        let images = allFiles.filter(file => {
            const ext = path.extname(file).toLowerCase();
            return SUPPORTED_EXTENSIONS.includes(ext);
        });

        // 3. Write default SVGs if no image files exist
        if (images.length === 0) {
            DEFAULT_SVGS.forEach((svgContent, index) => {
                const filename = `default-slide-${index + 1}.svg`;
                fs.writeFileSync(path.join(dirPath, filename), svgContent, 'utf-8');
            });
            // Re-read directory
            images = fs.readdirSync(dirPath).filter(file => {
                const ext = path.extname(file).toLowerCase();
                return SUPPORTED_EXTENSIONS.includes(ext);
            });
        }

        // Sort images alphabetically for a consistent order
        images.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

        // 4. Create texts.txt if it doesn't exist
        if (!fs.existsSync(textsFilePath)) {
            fs.writeFileSync(textsFilePath, DEFAULT_TEXTS.join('\n'), 'utf-8');
        }

        // 5. Read texts.txt
        let lines = fs.readFileSync(textsFilePath, 'utf-8')
            .split('\n')
            .map(line => line.trim())
            .filter(line => line.length > 0);

        // 6. Auto-Increment: if images exceed lines, append new ones automatically
        if (images.length > lines.length) {
            const newLines: string[] = [];
            for (let i = lines.length; i < images.length; i++) {
                const autoLine = `Premium Service Highlight ${i + 1} | Highly-rated home service matching your requirement.`;
                newLines.push(autoLine);
            }
            // Append and reload
            fs.appendFileSync(textsFilePath, '\n' + newLines.join('\n'), 'utf-8');
            lines = fs.readFileSync(textsFilePath, 'utf-8')
                .split('\n')
                .map(line => line.trim())
                .filter(line => line.length > 0);
        }

        // 7. Map to Slide structures
        return images.map((image, index) => {
            const line = lines[index] || `Premium Service Highlight ${index + 1} | Highly-rated home service matching your requirement.`;
            const separatorIndex = line.indexOf('|');
            let title = line;
            let subtitle = "";

            if (separatorIndex !== -1) {
                title = line.substring(0, separatorIndex).trim();
                subtitle = line.substring(separatorIndex + 1).trim();
            }

            return {
                imageUrl: `/hero-slides/${image}`,
                title,
                subtitle
            };
        });

    } catch (error) {
        console.error('Error handling hero slides filesystem utilities:', error);
        // Resilient fallback array
        return [
            {
                imageUrl: '',
                title: "Need Help at Home?",
                subtitle: "Book Verified Experts Instantly"
            }
        ];
    }
}
