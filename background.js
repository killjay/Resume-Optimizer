class BackgroundService {
    constructor() {
        this.init();
    }

    init() {
        chrome.runtime.onInstalled.addListener((details) => {
            if (details.reason === 'install') {
                this.onInstall();
            } else if (details.reason === 'update') {
                this.onUpdate();
            }
        });

        chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
            this.handleMessage(request, sender, sendResponse);
            return true;
        });

        chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
            if (changeInfo.status === 'complete' && tab.url) {
                this.onTabUpdated(tabId, tab);
            }
        });
    }

    onInstall() {
        console.log('Resume AI Optimizer installed');
        chrome.storage.local.set({
            firstRun: true,
            settings: {
                autoAnalyze: true,
                theme: 'light'
            }
        });
    }

    onUpdate() {
        console.log('Resume AI Optimizer updated');
    }

    async handleMessage(request, sender, sendResponse) {
        try {
            switch (request.action) {
                case 'extractJobDescription':
                    const result = await this.extractJobDescriptionFromTab(sender.tab?.id);
                    sendResponse({ success: true, data: result });
                    break;

                case 'analyzeResume':
                    const analysis = await this.analyzeResume(request.resume, request.jobDescription);
                    sendResponse({ success: true, data: analysis });
                    break;

                case 'optimizeResume':
                    const optimized = await this.optimizeResume(request.resume, request.jobDescription);
                    sendResponse({ success: true, data: optimized });
                    break;

                case 'callClaudeAPI':
                    const apiResult = await this.callClaudeAPIWithRetry(request.apiKey, request.prompt, request.retryCount || 0);
                    sendResponse({ success: true, data: apiResult });
                    break;

                case 'saveApiKey':
                    await chrome.storage.local.set({ claudeApiKey: request.apiKey });
                    sendResponse({ success: true });
                    break;

                case 'getApiKey':
                    const { claudeApiKey } = await chrome.storage.local.get(['claudeApiKey']);
                    sendResponse({ success: true, data: claudeApiKey });
                    break;

                case 'testApiKey':
                    await this.testApiKey(request.apiKey);
                    sendResponse({ success: true });
                    break;

                default:
                    sendResponse({ success: false, error: 'Unknown action' });
            }
        } catch (error) {
            console.error('Background script error:', error);
            sendResponse({ success: false, error: error.message });
        }
    }

    async extractJobDescriptionFromTab(tabId) {
        if (!tabId) return null;

        try {
            const results = await chrome.scripting.executeScript({
                target: { tabId },
                function: () => {
                    const extractor = window.extractor;
                    if (extractor) {
                        return extractor.getJobDescription();
                    }
                    return null;
                }
            });

            return results[0]?.result || null;
        } catch (error) {
            console.error('Error extracting job description:', error);
            return null;
        }
    }

    async analyzeResume(resume, jobDescription) {
        const { claudeApiKey } = await chrome.storage.local.get(['claudeApiKey']);
        
        if (!claudeApiKey) {
            throw new Error('Claude API key not configured');
        }

        const prompt = `You are an expert resume analyst. Respond with ONLY valid JSON, strictly adhering to the format below. Do not include explanations, apologies, or additional text. Analyze the compatibility between the provided resume and job description. Provide a numerical score (0-100) based on how well the resume matches the job requirements. List specific strengths, weaknesses, and actionable recommendations based on skills, experience, and qualifications.

Resume:
${resume}

Job Description:
${jobDescription}

JSON Response (no other text):
{
    "score": 0,
    "analysis": {
        "strengths": [],
        "weaknesses": [],
        "recommendations": []
    }
}`;

        const result = await this.callClaudeAPI(claudeApiKey, prompt);
        console.log('Background analyzeResume response:', result);
        return result;
    }

    async optimizeResume(resume, jobDescription) {
        const { claudeApiKey } = await chrome.storage.local.get(['claudeApiKey']);
        
        if (!claudeApiKey) {
            throw new Error('Claude API key not configured');
        }

        const prompt = `You are an expert resume writer. Respond with ONLY the optimized resume text. No JSON, no explanations, no additional text, no apologies. Optimize the resume for the given job description, keeping all information truthful but tailoring it to better match the job requirements. Focus on relevant keywords, skills, and experiences.

Original Resume:
${resume}

Job Description:
${jobDescription}`;

        const result = await this.callClaudeAPI(claudeApiKey, prompt);
        console.log('Background optimizeResume response:', result);
        return result;
    }

    async callClaudeAPI(apiKey, prompt) {
        const response = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01',
                'anthropic-dangerous-direct-browser-access': 'true'
            },
            body: JSON.stringify({
                model: 'claude-3-sonnet-20240229',
                max_tokens: 4000,
                messages: [{
                    role: 'user',
                    content: prompt
                }]
            })
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(`API Error: ${response.status} - ${errorData.error?.message || 'Unknown error'}`);
        }

        const data = await response.json();
        const text = data.content[0].text;
        console.log('Background API response:', text);
        return text;
    }

    async callClaudeAPIWithRetry(apiKey, prompt, retryCount = 0) {
        const maxRetries = 3;
        const baseDelay = 2000;

        try {
            return await this.callClaudeAPI(apiKey, prompt);
        } catch (error) {
            if (error.message.includes('429') && retryCount < maxRetries) {
                const delay = baseDelay * Math.pow(2, retryCount);
                console.log(`Rate limit hit, retrying in ${delay}ms (attempt ${retryCount + 1}/${maxRetries})`);
                await new Promise(resolve => setTimeout(resolve, delay));
                return await this.callClaudeAPIWithRetry(apiKey, prompt, retryCount + 1);
            }
            throw error;
        }
    }

    async testApiKey(apiKey) {
        const modelsToTry = [
            'claude-3-sonnet-20240229',
            'claude-3-haiku-20240307'
        ];

        for (let i = 0; i < modelsToTry.length; i++) {
            const model = modelsToTry[i];
            try {
                const response = await fetch('https://api.anthropic.com/v1/messages', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-api-key': apiKey,
                        'anthropic-version': '2023-06-01',
                        'anthropic-dangerous-direct-browser-access': 'true'
                    },
                    body: JSON.stringify({
                        model: model,
                        max_tokens: 10,
                        messages: [{
                            role: 'user',
                            content: 'Hello'
                        }]
                    })
                });

                if (response.ok) {
                    await chrome.storage.local.set({ workingModel: model });
                    return;
                }

                const errorData = await response.json().catch(() => ({}));
                if (i === modelsToTry.length - 1) {
                    throw new Error(errorData.error?.message || `HTTP ${response.status}`);
                }
                continue;
            } catch (error) {
                if (i === modelsToTry.length - 1) {
                    throw error;
                }
                continue;
            }
        }
    }

    onTabUpdated(tabId, tab) {
        if (this.isJobSite(tab.url)) {
            chrome.scripting.executeScript({
                target: { tabId },
                function: () => {
                    return window.resumeAIContentScriptLoaded === true;
                }
            }).then((results) => {
                const isAlreadyLoaded = results[0]?.result === true;
                
                if (!isAlreadyLoaded) {
                    chrome.scripting.executeScript({
                        target: { tabId },
                        files: ['content.js']
                    }).catch(error => {
                        console.log('Content script injection:', error.message);
                    });
                }
            }).catch(error => {
                chrome.scripting.executeScript({
                    target: { tabId },
                    files: ['content.js']
                }).catch(error => {
                    console.log('Content script injection:', error.message);
                });
            });
        }
    }

    isJobSite(url) {
        const jobSites = [
            'linkedin.com',
            'indeed.com',
            'glassdoor.com',
            'monster.com',
            'ziprecruiter.com',
            'careerbuilder.com',
            'dice.com',
            'simplyhired.com',
            'jobs.com'
        ];

        return jobSites.some(site => url && url.includes(site));
    }
}

new BackgroundService();