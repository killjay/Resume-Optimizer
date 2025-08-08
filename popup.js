class ResumeAI {
    constructor() {
        this.currentResume = null;
        this.jobDescription = null;
        this.originalScore = null;
        this.optimizedResume = null;
        this.apiKey = null;
        this.init();
    }

    async init() {
        await this.loadApiKey();
        await this.loadWorkingModel();
        this.setupEventListeners();
        this.setupDragAndDrop();
        await this.extractJobDescription();
    }

    async loadApiKey() {
        const result = await chrome.storage.local.get(['claudeApiKey']);
        this.apiKey = result.claudeApiKey;
    }

    async loadWorkingModel() {
        const result = await chrome.storage.local.get(['workingModel']);
        this.workingModel = result.workingModel || 'claude-3-sonnet-20240229';
    }

    setupEventListeners() {
        const safeAddEventListener = (id, event, handler) => {
            const element = document.getElementById(id);
            if (element) {
                element.addEventListener(event, handler);
            } else {
                console.warn(`Element with ID '${id}' not found`);
            }
        };

        safeAddEventListener('choose-file-btn', 'click', () => {
            const fileInput = document.getElementById('file-input');
            if (fileInput) fileInput.click();
        });

        safeAddEventListener('file-input', 'change', (e) => {
            this.handleFileUpload(e.target.files[0]);
        });

        safeAddEventListener('remove-file', 'click', () => {
            this.removeFile();
        });

        safeAddEventListener('details-btn', 'click', () => {
            this.showDetails();
        });

        safeAddEventListener('modify-btn', 'click', () => {
            this.modifyResume();
        });

        safeAddEventListener('back-to-analysis', 'click', () => {
            this.showSection('analysis-section');
        });

        safeAddEventListener('back-to-analysis-2', 'click', () => {
            this.showSection('analysis-section');
        });

        safeAddEventListener('settings-toggle', 'click', () => {
            this.toggleSettings();
        });

        safeAddEventListener('save-api-key', 'click', () => {
            this.saveApiKey();
        });

        safeAddEventListener('api-key', 'keypress', (e) => {
            if (e.key === 'Enter') {
                this.saveApiKey();
            }
        });

        safeAddEventListener('toggle-password', 'click', () => {
            const input = document.getElementById('api-key');
            const button = document.getElementById('toggle-password');
            if (input && button) {
                if (input.type === 'password') {
                    input.type = 'text';
                    button.textContent = '🙈';
                } else {
                    input.type = 'password';
                    button.textContent = '👁️';
                }
            }
        });
    }

    setupDragAndDrop() {
        const uploadArea = document.getElementById('upload-area');
        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            uploadArea.addEventListener(eventName, this.preventDefaults, false);
        });

        ['dragenter', 'dragover'].forEach(eventName => {
            uploadArea.addEventListener(eventName, () => {
                uploadArea.classList.add('dragover');
            }, false);
        });

        ['dragleave', 'drop'].forEach(eventName => {
            uploadArea.addEventListener(eventName, () => {
                uploadArea.classList.remove('dragover');
            }, false);
        });

        uploadArea.addEventListener('drop', (e) => {
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                this.handleFileUpload(files[0]);
            }
        }, false);
    }

    preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
    }

    async extractJobDescription() {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            const results = await chrome.scripting.executeScript({
                target: { tabId: tab.id },
                function: () => {
                    const selectors = [
                        '.job-description',
                        '.jobDescriptionContent',
                        '[data-testid="job-description"]',
                        '.description',
                        '.job-content',
                        '.posting-description',
                        '#job-details',
                        '.job-details-content'
                    ];

                    for (const selector of selectors) {
                        const element = document.querySelector(selector);
                        if (element) {
                            return element.innerText.trim();
                        }
                    }

                    const allText = document.body.innerText;
                    const words = allText.split(' ');
                    if (words.length > 100) {
                        return allText.substring(0, 2000);
                    }

                    return null;
                }
            });

            if (results[0]?.result) {
                this.jobDescription = results[0].result;
                console.log('Extracted job description:', this.jobDescription.substring(0, 200) + '...');
            } else {
                console.warn('No job description found on current page, using fallback');
                // Fallback job description for testing
                this.jobDescription = `Software Engineer - Full Stack
XYZ Tech Solutions
Location: Remote

Responsibilities:
- Develop and maintain scalable web applications using React, Node.js, and TypeScript
- Design and implement RESTful APIs and microservices
- Collaborate with cross-functional teams to deliver high-quality software
- Optimize application performance and ensure scalability
- Write unit tests and participate in code reviews

Requirements:
- Bachelor's degree in Computer Science or related field
- 4+ years of experience in full-stack development
- Strong proficiency in JavaScript, React, Node.js, and TypeScript
- Experience with cloud platforms (e.g., AWS)
- Familiarity with CI/CD pipelines and DevOps practices
- Excellent problem-solving and communication skills

Preferred:
- Experience with GraphQL
- Knowledge of database systems like MongoDB or PostgreSQL`;
                console.log('Using fallback job description:', this.jobDescription.substring(0, 200) + '...');
            }
        } catch (error) {
            console.error('Error extracting job description:', error);
            // Fallback job description on error
            this.jobDescription = `Software Engineer - Full Stack
XYZ Tech Solutions
Location: Remote

Responsibilities:
- Develop and maintain scalable web applications using React, Node.js, and TypeScript
- Design and implement RESTful APIs and microservices
- Collaborate with cross-functional teams to deliver high-quality software
- Optimize application performance and ensure scalability
- Write unit tests and participate in code reviews

Requirements:
- Bachelor's degree in Computer Science or related field
- 4+ years of experience in full-stack development
- Strong proficiency in JavaScript, React, Node.js, and TypeScript
- Experience with cloud platforms (e.g., AWS)
- Familiarity with CI/CD pipelines and DevOps practices
- Excellent problem-solving and communication skills

Preferred:
- Experience with GraphQL
- Knowledge of database systems like MongoDB or PostgreSQL`;
            console.log('Using fallback job description due to error:', this.jobDescription.substring(0, 200) + '...');
        }
    }

    async handleFileUpload(file) {
        if (!file) return;

        const allowedTypes = [
            'text/plain',
            'application/pdf',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        ];

        if (!allowedTypes.includes(file.type)) {
            alert('Please upload a TXT, PDF, DOC, or DOCX file.');
            return;
        }

        this.showLoading('📄 Reading file...');

        try {
            const fileContent = await this.readFileAsText(file);
            this.currentResume = fileContent;
            console.log('Extracted resume text:', this.currentResume.substring(0, 200) + '...');

            if (file.type === 'application/pdf') {
                this.showLoading('✅ PDF text extracted successfully!');
                await new Promise(resolve => setTimeout(resolve, 1500));
            }

            const fileNameElement = document.getElementById('file-name');
            const fileInfoElement = document.getElementById('file-info');
            const uploadAreaElement = document.getElementById('upload-area');

            if (fileNameElement) fileNameElement.textContent = file.name;
            if (fileInfoElement) fileInfoElement.style.display = 'flex';
            if (uploadAreaElement) uploadAreaElement.style.display = 'none';

            this.showLoading('🔍 Extracting job description from current page...');
            await new Promise(resolve => setTimeout(resolve, 1000));

            await this.analyzeResume();
        } catch (error) {
            console.error('Error processing file:', error);
            alert(`Error processing file: ${error.message}\nPlease ensure the PDF is text-based or convert it to TXT.`);
            this.removeFile();
        } finally {
            this.hideLoading();
        }
    }

    async readFileAsText(file) {
        return new Promise((resolve, reject) => {
            if (file.type === 'application/pdf') {
                this.extractPDFText(file)
                    .then(text => {
                        if (text && text.trim().length > 100) {
                            resolve(text);
                        } else {
                            reject(new Error('Could not extract readable text from PDF. Please try a text-based PDF or convert to TXT.'));
                        }
                    })
                    .catch(error => {
                        reject(new Error('PDF text extraction failed: ' + error.message));
                    });
                return;
            }

            const reader = new FileReader();
            reader.onload = (e) => {
                const content = e.target.result;
                if (content.includes('%PDF') || content.includes('<<') || content.includes('endobj')) {
                    reject(new Error('This appears to be a binary file. Please convert your resume to plain text (.txt) format.'));
                    return;
                }
                if (content.trim().length < 100) {
                    reject(new Error('The file content is too short. Please ensure your resume contains readable text.'));
                    return;
                }
                resolve(content);
            };
            reader.onerror = (e) => reject(new Error('Error reading file: ' + e.message));
            reader.readAsText(file, 'UTF-8');
        });
    }

    async extractPDFText(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = async (e) => {
                try {
                    const arrayBuffer = e.target.result;
                    const text = await this.parsePDFContent(arrayBuffer);
                    resolve(text);
                } catch (error) {
                    reject(new Error('PDF parsing error: ' + error.message));
                }
            };
            reader.onerror = () => reject(new Error('Failed to read PDF file'));
            reader.readAsArrayBuffer(file);
        });
    }

    async parsePDFContent(arrayBuffer) {
        const uint8Array = new Uint8Array(arrayBuffer);
        let text = '';
        let binaryString = '';
        for (let i = 0; i < uint8Array.length; i++) {
            binaryString += String.fromCharCode(uint8Array[i]);
        }

        const textPatterns = [
            /\((.*?)\)/g,
            /\[(.*?)\]/g,
            /\/T\((.*?)\)/g
        ];

        for (const pattern of textPatterns) {
            const matches = binaryString.match(pattern);
            if (matches) {
                matches.forEach(match => {
                    const cleanMatch = match.replace(/[()[\]]|\/T/g, '').trim();
                    if (cleanMatch.length > 2 && !cleanMatch.includes('/') && !cleanMatch.includes('<<')) {
                        text += cleanMatch + ' ';
                    }
                });
            }
        }

        const readableText = binaryString.replace(/[^\x20-\x7E\n\r]/g, ' ').replace(/\s+/g, ' ').trim();
        if (readableText.length > text.length) {
            text = readableText;
        }

        text = text
            .replace(/\s+/g, ' ')
            .replace(/[^\w\s@.,()-]/g, ' ')
            .trim();

        if (text.length < 100) {
            throw new Error('Insufficient text extracted from PDF');
        }

        return text;
    }

    removeFile() {
        this.currentResume = null;
        this.originalScore = null;
        document.getElementById('file-info').style.display = 'none';
        document.getElementById('upload-area').style.display = 'block';
        document.getElementById('file-input').value = '';
        this.showSection('upload-section');
    }

    // Updated validation function
    validateAnalysisResult(result) {
        // Check if result exists and is an object
        if (!result || typeof result !== 'object') {
            console.error('Result is not an object:', result);
            return false;
        }
        
        // Check score - allow 0, but require it to be a number in valid range
        if (typeof result.score !== 'number' || 
            isNaN(result.score) || 
            result.score < 0 || 
            result.score > 100) {
            console.error('Invalid score:', result.score, 'Type:', typeof result.score);
            return false;
        }
        
        // Check analysis object exists
        if (!result.analysis || typeof result.analysis !== 'object') {
            console.error('Analysis object missing or invalid:', result.analysis);
            return false;
        }
        
        // Check all required arrays exist and are arrays
        const requiredArrays = ['strengths', 'weaknesses', 'recommendations'];
        for (const arrayName of requiredArrays) {
            if (!Array.isArray(result.analysis[arrayName])) {
                console.error(`${arrayName} is not an array:`, result.analysis[arrayName]);
                return false;
            }
        }
        
        return true;
    }

    async analyzeResume() {
        if (!this.apiKey) {
            alert('Please set your Claude API key in settings first.');
            this.toggleSettings();
            return;
        }

        if (!this.jobDescription) {
            this.showLoading('⚠️ No job description found. Using fallback job description.');
            await new Promise(resolve => setTimeout(resolve, 2000));
            // Ensure fallback is set
            if (!this.jobDescription) {
                await this.extractJobDescription();
            }
        }

        this.showLoading('🤖 AI is analyzing your resume...');
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        this.showLoading('📊 Comparing skills and experience...');
        await new Promise(resolve => setTimeout(resolve, 1500));
        
        this.showLoading('🎯 Calculating compatibility score...');
        await new Promise(resolve => setTimeout(resolve, 1000));

        try {
            const analysis = await this.callClaudeAPI(
                `You are an expert resume analyst. Respond with ONLY valid JSON, strictly adhering to the format below. Do not include explanations, apologies, or additional text. Analyze the compatibility between the provided resume and job description. Provide a numerical score (0-100) based on how well the resume matches the job requirements. List specific strengths, weaknesses, and actionable recommendations based on skills, experience, and qualifications.

Resume:
${this.currentResume}

Job Description:
${this.jobDescription}

JSON Response (no other text):
{
    "score": 0,
    "analysis": {
        "strengths": [],
        "weaknesses": [],
        "recommendations": []
    }
}`
            );

            this.showLoading('📋 Processing analysis results...');
            await new Promise(resolve => setTimeout(resolve, 1000));

            if (!analysis || typeof analysis !== 'string') {
                throw new Error('Invalid API response: Empty or non-string response');
            }

            const trimmedAnalysis = analysis.trim();
            console.log('Raw API response:', trimmedAnalysis);

            if (!trimmedAnalysis.startsWith('{') || !trimmedAnalysis.endsWith('}')) {
                console.warn('API response is not JSON:', trimmedAnalysis);
                throw new Error('Invalid API response: Response is not valid JSON');
            }

            let result;
            try {
                result = JSON.parse(trimmedAnalysis);
            } catch (parseError) {
                console.warn('JSON parsing failed:', parseError, 'Response:', trimmedAnalysis);
                throw new Error('Failed to parse API response as JSON');
            }

            // Enhanced debugging logs
            console.log('Parsed result:', JSON.stringify(result, null, 2));
            console.log('Score type:', typeof result.score);
            console.log('Score value:', result.score);

            // Use the new validation function
            if (!this.validateAnalysisResult(result)) {
                throw new Error('Invalid API response: Missing or invalid required fields');
            }

            this.originalScore = result.score;
            this.analysisDetails = result.analysis;

            document.getElementById('compatibility-score').textContent = result.score;

            this.hideLoading();
            this.showSection('analysis-section');

        } catch (error) {
            console.error('Error analyzing resume:', error);
            this.hideLoading();
            alert(`Error analyzing resume: ${error.message}\nPlease check console logs for details and ensure your API key is valid.`);
        }
    }

    async showDetails() {
        if (!this.analysisDetails) return;

        const detailsContent = document.getElementById('details-content');
        detailsContent.innerHTML = `
            <h4>🎯 Strengths</h4>
            <ul>
                ${this.analysisDetails.strengths.map(item => `<li>${item}</li>`).join('')}
            </ul>
            
            <h4>⚠️ Areas for Improvement</h4>
            <ul>
                ${this.analysisDetails.weaknesses.map(item => `<li>${item}</li>`).join('')}
            </ul>
            
            <h4>💡 Recommendations</h4>
            <ul>
                ${this.analysisDetails.recommendations.map(item => `<li>${item}</li>`).join('')}
            </ul>
        `;

        this.showSection('details-section');
    }

    async modifyResume() {
        if (!this.apiKey || !this.currentResume || !this.jobDescription) return;

        this.showSection('modification-section');
        document.getElementById('modification-status').style.display = 'block';
        document.getElementById('modification-result').style.display = 'none';

        try {
            this.showLoading('🤖 AI is analyzing job requirements...');
            await new Promise(resolve => setTimeout(resolve, 1000));
            
            this.showLoading('✏️ Rewriting resume content...');
            await new Promise(resolve => setTimeout(resolve, 500));

            const optimizedResume = await this.callClaudeAPI(
                `You are an expert resume writer. Respond with ONLY the optimized resume text. No JSON, no explanations, no additional text, no apologies. Optimize the resume for the given job description, keeping all information truthful but tailoring it to better match the job requirements. Focus on relevant keywords, skills, and experiences.

Original Resume:
${this.currentResume}

Job Description:
${this.jobDescription}`
            );

            this.optimizedResume = optimizedResume;

            this.showLoading('✅ Resume optimization complete!');
            await new Promise(resolve => setTimeout(resolve, 1000));

            this.hideLoading();
            document.getElementById('modification-status').style.display = 'none';
            
            this.showOptimizationComplete();

        } catch (error) {
            console.error('Error optimizing resume:', error);
            this.hideLoading();
            
            if (error.message.includes('Rate limit')) {
                alert(`Rate limit reached. ${error.message}\nTip: Wait a few minutes or check your Anthropic plan at https://x.ai/api.`);
            } else {
                alert(`Error optimizing resume: ${error.message}`);
            }
        }
    }

    showOptimizationComplete() {
        const resultElement = document.getElementById('modification-result');
        if (!resultElement) {
            console.error('modification-result element not found');
            return;
        }

        resultElement.innerHTML = `
            <div class="optimization-complete">
                <div class="success-message">
                    <h3>✅ Resume Optimization Complete!</h3>
                    <p>Your resume has been optimized for this job posting.</p>
                </div>
                
                <div class="action-buttons">
                    <button id="analyze-optimized" class="btn-primary">
                        📊 Analyze & Compare
                    </button>
                    <button id="download-optimized" class="btn-secondary">
                        📥 Download Optimized Resume
                    </button>
                </div>
                
                <div class="preview-section">
                    <h4>Optimized Resume Preview:</h4>
                    <div class="resume-preview">
                        ${this.optimizedResume.substring(0, 300)}...
                        <button id="view-full-resume" class="btn-link">View Full Resume</button>
                    </div>
                </div>
            </div>
        `;

        const analyzeBtn = document.getElementById('analyze-optimized');
        if (analyzeBtn) {
            analyzeBtn.addEventListener('click', () => {
                this.analyzeOptimizedResume();
            });
        }

        const downloadBtn = document.getElementById('download-optimized');
        if (downloadBtn) {
            downloadBtn.addEventListener('click', () => {
                this.downloadOptimizedResume();
            });
        }

        const viewFullBtn = document.getElementById('view-full-resume');
        if (viewFullBtn) {
            viewFullBtn.addEventListener('click', () => {
                this.showFullOptimizedResume();
            });
        }

        resultElement.style.display = 'block';
    }

    async analyzeOptimizedResume() {
        this.showLoading('📊 Analyzing optimized resume...');
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        this.showLoading('🔢 Calculating compatibility scores...');
        await new Promise(resolve => setTimeout(resolve, 500));

        try {
            const analysis = await this.callClaudeAPI(
                `You are an expert resume analyst. Respond with ONLY valid JSON, strictly adhering to the format below. Do not include explanations, apologies, or additional text. Compare the original and optimized resumes against the job description. Provide compatibility scores for both and a detailed comparison of improvements, key changes, and additional recommendations.

Original Resume:
${this.currentResume}

Optimized Resume:
${this.optimizedResume}

Job Description:
${this.jobDescription}

JSON Response (no other text):
{
    "originalScore": 0,
    "optimizedScore": 0,
    "comparison": {
        "improvements": [],
        "keyChanges": [],
        "recommendations": []
    }
}`
            );

            if (!analysis || typeof analysis !== 'string') {
                throw new Error('Invalid API response: Empty or non-string response');
            }

            const trimmedAnalysis = analysis.trim();
            console.log('Raw API response (optimized):', trimmedAnalysis);

            if (!trimmedAnalysis.startsWith('{') || !trimmedAnalysis.endsWith('}')) {
                console.warn('API response is not JSON:', trimmedAnalysis);
                throw new Error('Invalid API response: Response is not valid JSON');
            }

            let result;
            try {
                result = JSON.parse(trimmedAnalysis);
            } catch (jsonError) {
                console.warn('JSON parsing failed:', jsonError, 'Response:', trimmedAnalysis);
                throw new Error('Failed to parse API response as JSON');
            }

            if (!this.validateComparisonResult(result)) {
                throw new Error('Invalid API response: Missing or invalid required fields');
            }

            this.hideLoading();
            this.showComparisonResults(result);

        } catch (error) {
            console.error('Error analyzing optimized resume:', error);
            this.hideLoading();
            
            if (error.message.includes('Rate limit')) {
                alert(`Rate limit reached. ${error.message}\nTip: Wait a few minutes or check your Anthropic plan at https://x.ai/api.`);
            } else {
                alert(`Error analyzing resume: ${error.message}\nThe optimization was completed, but detailed analysis is not available. You can still download your optimized resume.`);
            }
        }
    }

    validateComparisonResult(result) {
        if (!result || typeof result !== 'object') {
            console.error('Comparison result is not an object:', result);
            return false;
        }
        
        // Fixed validation for scores - allow 0 but require numbers in valid range
        if (typeof result.originalScore !== 'number' || 
            isNaN(result.originalScore) || 
            result.originalScore < 0 || 
            result.originalScore > 100) {
            console.error('Invalid originalScore:', result.originalScore);
            return false;
        }
        
        if (typeof result.optimizedScore !== 'number' || 
            isNaN(result.optimizedScore) || 
            result.optimizedScore < 0 || 
            result.optimizedScore > 100) {
            console.error('Invalid optimizedScore:', result.optimizedScore);
            return false;
        }
        
        if (!result.comparison || typeof result.comparison !== 'object') {
            console.error('Comparison object missing or invalid:', result.comparison);
            return false;
        }
        
        const comparison = result.comparison;
        if (!Array.isArray(comparison.improvements) || 
            !Array.isArray(comparison.keyChanges) || 
            !Array.isArray(comparison.recommendations)) {
            console.error('Comparison arrays invalid:', comparison);
            return false;
        }
        
        return true;
    }

    showComparisonResults(analysis) {
        const resultElement = document.getElementById('modification-result');
        if (!resultElement) {
            console.error('modification-result element not found');
            return;
        }

        resultElement.innerHTML = `
            <div class="comparison-results">
                <div class="score-comparison">
                    <div class="score-item">
                        <label>Original Resume</label>
                        <div class="score-value">${analysis.originalScore}%</div>
                    </div>
                    <div class="score-arrow">→</div>
                    <div class="score-item improved">
                        <label>Optimized Resume</label>
                        <div class="score-value">${analysis.optimizedScore}%</div>
                    </div>
                </div>

                <div class="improvement-badge">
                    <span>+${analysis.optimizedScore - analysis.originalScore}% improvement</span>
                </div>

                <div class="analysis-details">
                    <div class="detail-section">
                        <h4>✨ Key Improvements</h4>
                        <ul>
                            ${analysis.comparison.improvements.map(item => `<li>${item}</li>`).join('')}
                        </ul>
                    </div>

                    <div class="detail-section">
                        <h4>🔄 Major Changes</h4>
                        <ul>
                            ${analysis.comparison.keyChanges.map(item => `<li>${item}</li>`).join('')}
                        </ul>
                    </div>

                    <div class="detail-section">
                        <h4>💡 Additional Recommendations</h4>
                        <ul>
                            ${analysis.comparison.recommendations.map(item => `<li>${item}</li>`).join('')}
                        </ul>
                    </div>
                </div>

                <div class="action-buttons">
                    <button id="download-optimized-final" class="btn-primary">
                        📥 Download Optimized Resume
                    </button>
                    <button id="start-over" class="btn-secondary">
                        🔄 Try Another Resume
                    </button>
                </div>
            </div>
        `;

        const downloadFinalBtn = document.getElementById('download-optimized-final');
        if (downloadFinalBtn) {
            downloadFinalBtn.addEventListener('click', () => {
                this.downloadOptimizedResume();
            });
        }

        const startOverBtn = document.getElementById('start-over');
        if (startOverBtn) {
            startOverBtn.addEventListener('click', () => {
                this.removeFile();
            });
        }
    }

    showFullOptimizedResume() {
        const modal = document.createElement('div');
        modal.className = 'resume-modal';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>Optimized Resume</h3>
                    <button class="modal-close">&times;</button>
                </div>
                <div class="modal-body">
                    <pre>${this.optimizedResume}</pre>
                </div>
                <div class="modal-footer">
                    <button id="modal-download" class="btn-primary">📥 Download</button>
                    <button class="modal-close btn-secondary">Close</button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        const closeButtons = modal.querySelectorAll('.modal-close');
        closeButtons.forEach(btn => {
            if (btn) {
                btn.addEventListener('click', () => {
                    if (document.body.contains(modal)) {
                        document.body.removeChild(modal);
                    }
                });
            }
        });

        const modalDownloadBtn = document.getElementById('modal-download');
        if (modalDownloadBtn) {
            modalDownloadBtn.addEventListener('click', () => {
                this.downloadOptimizedResume();
                if (document.body.contains(modal)) {
                    document.body.removeChild(modal);
                }
            });
        }

        modal.addEventListener('click', (e) => {
            if (e.target === modal && document.body.contains(modal)) {
                document.body.removeChild(modal);
            }
        });
    }

    async callClaudeAPI(prompt, retryCount = 0) {
        if (!this.apiKey) {
            throw new Error('Claude API key not configured. Please add your API key in settings.');
        }

        const maxRetries = 3;
        const baseDelay = 2000;

        try {
            const response = await fetch('https://api.anthropic.com/v1/messages', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-api-key': this.apiKey,
                    'anthropic-version': '2023-06-01',
                    'anthropic-dangerous-direct-browser-access': 'true'
                },
                body: JSON.stringify({
                    model: this.workingModel || 'claude-3-sonnet-20240229',
                    max_tokens: 4000,
                    messages: [{
                        role: 'user',
                        content: prompt
                    }]
                })
            });

            if (!response.ok) {
                let errorMessage = `API Error: ${response.status}`;
                try {
                    const errorData = await response.json();
                    if (errorData.error && errorData.error.message) {
                        errorMessage = errorData.error.message;
                    }
                } catch (e) {
                    // Ignore JSON parsing errors
                }

                if (response.status === 429) {
                    if (retryCount < maxRetries) {
                        const delay = baseDelay * Math.pow(2, retryCount);
                        this.showLoading(`⏳ Rate limit reached. Retrying in ${delay/1000} seconds... (${retryCount + 1}/${maxRetries})`);
                        await new Promise(resolve => setTimeout(resolve, delay));
                        return await this.callClaudeAPI(prompt, retryCount + 1);
                    } else {
                        throw new Error('Rate limit exceeded. Please wait a few minutes and try again.');
                    }
                } else if (response.status === 401) {
                    errorMessage = 'Invalid API key. Please check your Claude API key in settings.';
                } else if (response.status === 403) {
                    errorMessage = 'API access forbidden. Please check your API key permissions.';
                }

                throw new Error(errorMessage);
            }

            const data = await response.json();
            const text = data.content[0].text;
            console.log('API response received:', text);
            return text;
        } catch (error) {
            console.error('API call error:', error);
            if (error.message.includes('Failed to fetch') || error.message.includes('CORS')) {
                return await this.callClaudeAPIThroughBackground(prompt, retryCount);
            }
            throw error;
        }
    }

    async callClaudeAPIThroughBackground(prompt, retryCount = 0) {
        return new Promise((resolve, reject) => {
            chrome.runtime.sendMessage({
                action: 'callClaudeAPI',
                prompt: prompt,
                apiKey: this.apiKey,
                retryCount: retryCount
            }, (response) => {
                if (response.success) {
                    console.log('Background API response:', response.data);
                    resolve(response.data);
                } else {
                    console.error('Background API error:', response.error);
                    reject(new Error(response.error));
                }
            });
        });
    }

    downloadOptimizedResume() {
        if (!this.optimizedResume) return;

        const blob = new Blob([this.optimizedResume], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'optimized_resume.txt';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    toggleSettings() {
        const isVisible = document.getElementById('settings-section').style.display !== 'none';
        if (isVisible) {
            this.showSection('upload-section');
        } else {
            this.showSection('settings-section');
            document.getElementById('api-key').value = this.apiKey || '';
        }
    }

    async saveApiKey() {
        const apiKey = document.getElementById('api-key').value.trim();
        const statusElement = document.getElementById('api-key-status');
        
        if (!apiKey) {
            this.showApiKeyStatus('Please enter a valid API key.', 'error');
            return;
        }

        if (!apiKey.startsWith('sk-ant-')) {
            this.showApiKeyStatus('Invalid API key format. Claude API keys should start with "sk-ant-"', 'error');
            return;
        }

        this.showApiKeyStatus('Validating API key...', 'validating');

        try {
            await this.testApiKey(apiKey);
            await chrome.storage.local.set({ claudeApiKey: apiKey });
            this.apiKey = apiKey;
            
            this.showApiKeyStatus('✅ API key validated and saved successfully!', 'success');
            
            setTimeout(() => {
                this.showSection('upload-section');
                this.showApiKeyStatus('', '');
            }, 2000);
            
        } catch (error) {
            this.showApiKeyStatus(`❌ Validation failed: ${error.message}`, 'error');
            console.error('API key validation error:', error);
        }
    }

    showApiKeyStatus(message, type) {
        const statusElement = document.getElementById('api-key-status');
        if (statusElement) {
            statusElement.textContent = message;
            statusElement.className = `api-key-status ${type}`;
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
                    this.workingModel = model;
                    await chrome.storage.local.set({ workingModel: model });
                    return;
                }

                const errorData = await response.json().catch(() => ({}));
                if (i === modelsToTry.length - 1) {
                    throw new Error(errorData.error?.message || `HTTP ${response.status}`);
                }
                continue;

            } catch (error) {
                if (error.message.includes('CORS') || error.message.includes('Failed to fetch')) {
                    return new Promise((resolve, reject) => {
                        chrome.runtime.sendMessage({
                            action: 'testApiKey',
                            apiKey: apiKey
                        }, (response) => {
                            if (response.success) {
                                this.workingModel = model;
                                chrome.storage.local.set({ workingModel: model });
                                resolve();
                            } else {
                                reject(new Error(response.error));
                            }
                        });
                    });
                }
                
                if (i === modelsToTry.length - 1) {
                    throw error;
                }
                continue;
            }
        }
    }

    showSection(sectionId) {
        const sections = ['upload-section', 'analysis-section', 'details-section', 'modification-section', 'settings-section'];
        sections.forEach(id => {
            const element = document.getElementById(id);
            if (element) {
                element.style.display = id === sectionId ? 'block' : 'none';
            }
        });
    }

    showLoading(text) {
        const loadingText = document.getElementById('loading-text');
        const loadingOverlay = document.getElementById('loading-overlay');
        
        if (loadingText) loadingText.textContent = text;
        if (loadingOverlay) loadingOverlay.style.display = 'flex';
    }

    hideLoading() {
        const loadingOverlay = document.getElementById('loading-overlay');
        if (loadingOverlay) loadingOverlay.style.display = 'none';
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new ResumeAI();
});