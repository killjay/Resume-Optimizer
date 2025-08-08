if (!window.resumeAIContentScriptLoaded) {
    window.resumeAIContentScriptLoaded = true;

    class JobDescriptionExtractor {
        constructor() {
            this.jobSites = {
                'linkedin.com': {
                    selectors: [
                        '.job-details-jobs-unified-top-card__job-description',
                        '.jobs-description-content__text',
                        '.jobs-box__html-content'
                    ]
                },
                'indeed.com': {
                    selectors: [
                        '.jobsearch-jobDescriptionText',
                        '#jobDescriptionText',
                        '.icl-u-xs-mt--xs'
                    ]
                },
                'glassdoor.com': {
                    selectors: [
                        '.jobDescriptionContent',
                        '[data-test="job-description"]',
                        '.css-58irgn'
                    ]
                },
                'monster.com': {
                    selectors: [
                        '.job-description',
                        '.mux-job-description'
                    ]
                },
                'ziprecruiter.com': {
                    selectors: [
                        '.job_description',
                        '.jobDescriptionSection'
                    ]
                }
            };
        }

        extractJobDescription() {
            const hostname = window.location.hostname;
            const siteConfig = this.findSiteConfig(hostname);
            
            if (siteConfig) {
                return this.extractFromSelectors(siteConfig.selectors);
            }
            
            return this.genericExtraction();
        }

        findSiteConfig(hostname) {
            for (const [site, config] of Object.entries(this.jobSites)) {
                if (hostname.includes(site)) {
                    return config;
                }
            }
            return null;
        }

        extractFromSelectors(selectors) {
            for (const selector of selectors) {
                const element = document.querySelector(selector);
                if (element && element.innerText.trim().length > 100) {
                    return this.cleanText(element.innerText);
                }
            }
            return null;
        }

        genericExtraction() {
            const genericSelectors = [
                '[class*="job-description"]',
                '[class*="jobDescription"]',
                '[class*="description"]',
                '[id*="job-description"]',
                '[id*="jobDescription"]',
                '[data-testid*="description"]',
                '.posting-description',
                '.job-content',
                '.job-details',
                '.position-description'
            ];

            for (const selector of genericSelectors) {
                const elements = document.querySelectorAll(selector);
                for (const element of elements) {
                    const text = element.innerText.trim();
                    if (text.length > 200 && this.isLikelyJobDescription(text)) {
                        return this.cleanText(text);
                    }
                }
            }

            return null;
        }

        isLikelyJobDescription(text) {
            const jobKeywords = [
                'responsibilities', 'requirements', 'qualifications', 'experience',
                'skills', 'duties', 'position', 'role', 'candidate', 'applicant',
                'education', 'degree', 'years of experience', 'preferred', 'required'
            ];

            const lowerText = text.toLowerCase();
            const keywordCount = jobKeywords.filter(keyword => 
                lowerText.includes(keyword)
            ).length;

            return keywordCount >= 3;
        }

        cleanText(text) {
            return text
                .replace(/\s+/g, ' ')
                .replace(/[\r\n]+/g, '\n')
                .trim()
                .substring(0, 5000);
        }

        getJobDescription() {
            return this.extractJobDescription();
        }
    }

    if (!window.extractor) {
        window.extractor = new JobDescriptionExtractor();
    }

    if (!window.resumeAIMessageListenerAdded) {
        window.resumeAIMessageListenerAdded = true;
        chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
            if (request.action === 'extractJobDescription') {
                const jobDescription = window.extractor.getJobDescription();
                sendResponse({ jobDescription });
            }
            return true;
        });
    }
}