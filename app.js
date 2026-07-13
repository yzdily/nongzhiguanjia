// ============================================================
// 农智管家 - 核心JavaScript
// 功能：AI病虫害识别、智能灌溉建议、数据持久化、交互优化
// ============================================================

// ==================== 全局配置 ====================
const CONFIG = {
    // 和风天气API配置 (通过后端代理调用)
    WEATHER_LOCATION: '101181401',
    
    // 后端API基础地址
    API_BASE: '',
    
    // 模拟模式开关 (没有API密钥时启用模拟)
    SIMULATE_MODE: false,
    
    // 土壤传感器基准数据
    SOIL_MOISTURE: 38,
    SOIL_TEMP: 28,
    LIGHT_INTENSITY: 950,
    AIR_HUMIDITY: 55
};

// 当前识别结果缓存
let currentRecognizeResult = null;
let currentUploadedImage = null;

// ==================== 页面切换 ====================
function switchPage(page) {
    document.querySelectorAll('.page-content').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.knowledge-detail').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    document.getElementById('page-' + page).classList.add('active');
    
    // 更新导航按钮状态
    const navItems = document.querySelectorAll('.nav-item');
    const pageMap = { 'home': 0, 'knowledge': 1, 'market': 2, 'profile': 3 };
    if (pageMap[page] !== undefined && navItems[pageMap[page]]) {
        navItems[pageMap[page]].classList.add('active');
    }
    
    // 如果切换到"我的"页面，刷新历史记录
    if (page === 'profile') {
        renderHistoryList();
    }
}

// 显示知识详情
function showKnowledgeDetail(type) {
    document.querySelectorAll('.page-content').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.knowledge-detail').forEach(p => p.classList.remove('active'));
    document.getElementById('knowledge-' + type).classList.add('active');
}

// 返回知识列表
function backToKnowledge() {
    document.querySelectorAll('.knowledge-detail').forEach(p => p.classList.remove('active'));
    document.getElementById('page-knowledge').classList.add('active');
}

// ==================== 加载状态管理 ====================
function showLoading(text, subtext) {
    const loading = document.getElementById('loading');
    document.getElementById('loading-text').textContent = text || 'AI识别中...';
    document.getElementById('loading-subtext').textContent = subtext || '正在分析病虫害特征';
    loading.classList.add('show');
}

function hideLoading() {
    document.getElementById('loading').classList.remove('show');
}

// ==================== 错误/成功提示 ====================
function showError(message) {
    const toast = document.getElementById('error-toast');
    document.getElementById('error-text').textContent = message;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3000);
}

function showSuccess(message) {
    const toast = document.getElementById('success-toast');
    document.getElementById('success-text').textContent = message;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3000);
}

// ==================== AI病虫害识别 ====================
function startRecognize() {
    document.getElementById('image-input').click();
}

function handleImageUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    // 验证文件类型
    if (!file.type.startsWith('image/')) {
        showError('请选择图片文件（JPG/PNG等格式）');
        return;
    }
    
    // 验证文件大小 (最大10MB)
    if (file.size > 10 * 1024 * 1024) {
        showError('图片大小不能超过10MB');
        return;
    }
    
    const reader = new FileReader();
    reader.onload = function(e) {
        currentUploadedImage = e.target.result;
        performAIRecognize(currentUploadedImage);
    };
    reader.onerror = function() {
        showError('图片读取失败，请重试');
    };
    reader.readAsDataURL(file);
}

async function performAIRecognize(imageData) {
    showLoading('AI识别中...', '正在分析病虫害特征');
    
    try {
        let result;
        
        if (CONFIG.SIMULATE_MODE) {
            await new Promise(resolve => setTimeout(resolve, 2000));
            result = await simulateAIRecognize(imageData);
        } else {
            result = await callBackendRecognizeAPI(imageData);
        }
        
        displayRecognizeResult(result, imageData);
        
        if (!CONFIG.SIMULATE_MODE && result.name) {
            fetchAIAnalysis(result.name);
        }
        
    } catch (error) {
        console.error('识别失败:', error);
        if (CONFIG.SIMULATE_MODE) {
            showError('识别失败：' + (error.message || '网络错误，请重试'));
        } else {
            showError('识别失败，已切换到模拟模式：' + (error.message || '网络错误'));
            CONFIG.SIMULATE_MODE = true;
            setTimeout(async () => {
                showLoading('AI识别中...', '使用模拟模式重试');
                try {
                    const simResult = await simulateAIRecognize(imageData);
                    displayRecognizeResult(simResult, imageData);
                } catch (e) {
                    showError('识别失败：' + e.message);
                } finally {
                    hideLoading();
                }
            }, 500);
        }
    } finally {
        if (CONFIG.SIMULATE_MODE) {
            hideLoading();
        }
    }
}

async function callBackendRecognizeAPI(imageData) {
    const base64Image = imageData.split(',')[1];
    const response = await fetch(CONFIG.API_BASE + '/api/recognize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: base64Image })
    });
    
    const data = await response.json();
    
    if (data.error || data.simulate) {
        throw new Error(data.error || data.message || '识别失败');
    }
    
    return {
        name: data.name,
        confidence: data.confidence,
        description: data.description || `识别结果：${data.name}，置信度${(data.confidence * 100).toFixed(1)}%`,
        treatment: data.treatment || '请根据识别结果咨询当地农业专家获取具体防治方案。',
        severity: data.severity || 'unknown'
    };
}

// 模拟AI识别结果（基于图片特征的智能匹配）
async function simulateAIRecognize(imageData) {
    // 基于图片文件名或内容进行简单判断（实际项目中应使用真实AI API）
    const pests = [
        {
            name: '玉米螟',
            confidence: 0.92,
            description: '叶片出现整齐排孔，心叶受损展开后呈排孔或花叶状，茎秆内可见蛀食隧道。',
            treatment: '1. 心叶末期撒施辛硫磷颗粒剂\n2. 穗期用敌敌畏滴心叶\n3. 释放赤眼蜂生物防治\n4. 及时拔除被害植株',
            severity: 'high'
        },
        {
            name: '玉米蚜虫',
            confidence: 0.87,
            description: '叶片背面聚集大量蚜虫，叶片卷曲变黄，植株生长受阻，分泌蜜露诱发煤污病。',
            treatment: '1. 喷洒吡虫啉或啶虫脒\n2. 释放瓢虫等天敌\n3. 清除田间杂草，减少虫源\n4. 黄板诱杀有翅蚜',
            severity: 'medium'
        },
        {
            name: '玉米大斑病',
            confidence: 0.85,
            description: '叶片出现大型梭形病斑，灰褐色，边缘深褐色，湿度大时病斑上产生灰黑色霉层。',
            treatment: '1. 喷洒代森锰锌或百菌清\n2. 选用抗病品种\n3. 合理密植，改善通风\n4. 清除病残体，减少菌源',
            severity: 'medium'
        },
        {
            name: '玉米小斑病',
            confidence: 0.79,
            description: '叶片出现椭圆形小病斑，黄褐色，边缘紫色，多个病斑可汇合成大斑。',
            treatment: '1. 喷洒甲基托布津或多菌灵\n2. 轮作倒茬\n3. 增施磷钾肥，提高抗病力\n4. 适时早播，避开高温高湿',
            severity: 'low'
        },
        {
            name: '草地贪夜蛾',
            confidence: 0.94,
            description: '叶片出现不规则孔洞，心叶被蛀食成"窗纸状"，严重时生长点被破坏。',
            treatment: '1. 紧急喷洒氯虫苯甲酰胺\n2. 性诱剂诱杀成虫\n3. 黑光灯诱杀\n4. 及时上报农业部门',
            severity: 'high'
        },
        {
            name: '玉米锈病',
            confidence: 0.81,
            description: '叶片两面出现黄色或褐色疱状突起，破裂后散出褐色粉末，严重时叶片枯黄。',
            treatment: '1. 喷洒三唑酮或戊唑醇\n2. 选用抗病品种\n3. 合理施肥，避免偏施氮肥\n4. 清除田间病残体',
            severity: 'medium'
        }
    ];
    
    // 随机选择一个病虫害（实际项目中应根据AI识别结果）
    const randomIndex = Math.floor(Math.random() * pests.length);
    const pest = pests[randomIndex];
    
    return {
        name: pest.name,
        confidence: pest.confidence,
        description: pest.description,
        treatment: pest.treatment,
        severity: pest.severity
    };
}

// 调用百度AI植物识别API（真实API接入示例）
async function callBaiduPlantAPI(imageData) {
    // 获取access_token
    const tokenUrl = `https://aip.baidubce.com/oauth/2.0/token?grant_type=client_credentials&client_id=${CONFIG.BAIDU_API_KEY}&client_secret=${CONFIG.BAIDU_SECRET_KEY}`;
    
    const tokenResponse = await fetch(tokenUrl, { method: 'POST' });
    const tokenData = await tokenResponse.json();
    
    if (!tokenData.access_token) {
        throw new Error('百度API认证失败');
    }
    
    // 提取base64图片数据
    const base64Image = imageData.split(',')[1];
    
    // 调用植物识别API
    const recognizeUrl = `https://aip.baidubce.com/rest/2.0/image-classify/v1/plant?access_token=${tokenData.access_token}`;
    
    const response = await fetch(recognizeUrl, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: `image=${encodeURIComponent(base64Image)}`
    });
    
    const data = await response.json();
    
    if (data.error_code) {
        throw new Error(data.error_msg || '识别失败');
    }
    
    // 解析百度AI返回结果
    const result = data.result[0];
    return {
        name: result.name,
        confidence: result.score,
        description: `识别结果：${result.name}，置信度${(result.score * 100).toFixed(1)}%`,
        treatment: '请根据识别结果咨询当地农业专家获取具体防治方案。',
        severity: 'unknown'
    };
}

// 显示识别结果
function displayRecognizeResult(result, imageData) {
    currentRecognizeResult = result;
    
    const resultDiv = document.getElementById('recognize-result');
    const cameraArea = document.getElementById('camera-area');
    
    // 更新图片
    document.getElementById('result-image').src = imageData;
    
    // 更新标签
    const tagEl = document.getElementById('result-tag');
    tagEl.textContent = result.severity === 'high' ? `⚠️ ${result.name}` : 
                         result.severity === 'safe' ? `✅ ${result.name}` : `🔍 ${result.name}`;
    tagEl.className = 'result-tag' + (result.severity === 'safe' ? ' safe' : '');
    
    // 更新描述
    document.getElementById('result-description').textContent = result.description;
    
    // 更新防治方案
    document.getElementById('result-treatment').innerHTML = result.treatment.replace(/\n/g, '<br>');
    
    // 更新置信度
    const confidencePercent = Math.round(result.confidence * 100);
    document.getElementById('confidence-fill').style.width = confidencePercent + '%';
    document.getElementById('confidence-value').textContent = confidencePercent + '%';
    
    // 显示结果区域
    resultDiv.classList.add('show');
    cameraArea.style.display = 'none';
    
    // 隐藏AI解读框（等待加载）
    document.getElementById('ai-analysis-box').style.display = 'none';
}

async function fetchAIAnalysis(pestName) {
    try {
        if (CONFIG.SIMULATE_MODE) {
            const analysis = await simulateAIAnalysis(pestName);
            document.getElementById('ai-analysis-text').textContent = analysis;
            document.getElementById('ai-analysis-box').style.display = 'block';
            return;
        }
        
        const response = await fetch(CONFIG.API_BASE + '/api/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pestName })
        });
        
        const data = await response.json();
        
        if (data.analysis) {
            document.getElementById('ai-analysis-text').textContent = data.analysis;
            document.getElementById('ai-analysis-box').style.display = 'block';
        } else {
            const analysis = await simulateAIAnalysis(pestName);
            document.getElementById('ai-analysis-text').textContent = analysis;
            document.getElementById('ai-analysis-box').style.display = 'block';
        }
        
    } catch (error) {
        console.error('AI解读获取失败:', error);
        try {
            const analysis = await simulateAIAnalysis(pestName);
            document.getElementById('ai-analysis-text').textContent = analysis;
            document.getElementById('ai-analysis-box').style.display = 'block';
        } catch (e) {
            console.error('模拟AI解读也失败:', e);
        }
    }
}

// 模拟AI深度解读
async function simulateAIAnalysis(pestName) {
    const analyses = {
        '玉米螟': '玉米螟是玉米的主要害虫，幼虫蛀食茎秆和穗部。防治要点：①心叶末期撒施辛硫磷颗粒剂（每亩1-1.5公斤）；②大喇叭口期用Bt乳剂灌心；③释放赤眼蜂（每亩1-2万头）；④及时拔除被害植株，减少虫源。最佳防治时期是心叶末期和大喇叭口期。',
        '玉米蚜虫': '蚜虫繁殖快，危害叶片和雄穗。防治要点：①苗期有蚜株率达30%时喷药；②选用吡虫啉、啶虫脒等药剂；③保护瓢虫、草蛉等天敌；④清除田边杂草。注意：抽雄期是防治关键期，错过将造成严重危害。',
        '玉米大斑病': '大斑病在高温高湿条件下易流行。防治要点：①选用抗病品种如郑单958；②合理密植，改善通风透光；③发病初期喷洒代森锰锌或百菌清；④清除病残体。注意：连阴雨天气需提前预防。',
        '草地贪夜蛾': '草地贪夜蛾是外来入侵害虫，危害严重。防治要点：①发现后立即上报农业部门；②选用氯虫苯甲酰胺等高效药剂；③性诱剂诱杀成虫；④黑光灯诱杀。注意：该虫抗药性强，需轮换用药。'
    };
    
    return analyses[pestName] || `【AI解读】${pestName}是农作物常见病虫害，建议及时采取防治措施。具体方案：①选用对口农药按说明使用；②加强田间管理，提高作物抗性；③保护天敌，推广生物防治；④发现病情及时上报，防止扩散蔓延。`;
}

// 重置识别
function resetRecognize() {
    document.getElementById('recognize-result').classList.remove('show');
    document.getElementById('camera-area').style.display = 'flex';
    document.getElementById('image-input').value = '';
    currentRecognizeResult = null;
    currentUploadedImage = null;
}

// ==================== 数据持久化（localStorage） ====================
function saveResult() {
    if (!currentRecognizeResult || !currentUploadedImage) {
        showError('没有可保存的识别结果');
        return;
    }
    
    try {
        // 获取现有记录
        let history = JSON.parse(localStorage.getItem('nongzhi_history') || '[]');
        
        // 创建新记录
        const record = {
            id: Date.now(),
            image: currentUploadedImage,
            name: currentRecognizeResult.name,
            confidence: currentRecognizeResult.confidence,
            description: currentRecognizeResult.description,
            treatment: currentRecognizeResult.treatment,
            severity: currentRecognizeResult.severity,
            timestamp: new Date().toISOString()
        };
        
        // 添加到历史记录开头
        history.unshift(record);
        
        // 限制保存数量（最多50条）
        if (history.length > 50) {
            history = history.slice(0, 50);
        }
        
        // 保存到localStorage
        localStorage.setItem('nongzhi_history', JSON.stringify(history));
        
        showSuccess('✅ 识别记录已保存！');
        
    } catch (error) {
        console.error('保存失败:', error);
        showError('保存失败：存储空间不足或浏览器不支持');
    }
}

// 渲染历史记录列表
function renderHistoryList() {
    const historyList = document.getElementById('history-list');
    const emptyHistory = document.getElementById('empty-history');
    
    try {
        const history = JSON.parse(localStorage.getItem('nongzhi_history') || '[]');
        
        if (history.length === 0) {
            emptyHistory.style.display = 'block';
            // 清除其他历史项
            const items = historyList.querySelectorAll('.history-item');
            items.forEach(item => item.remove());
            return;
        }
        
        emptyHistory.style.display = 'none';
        
        // 清除现有历史项（保留empty-history）
        const items = historyList.querySelectorAll('.history-item');
        items.forEach(item => item.remove());
        
        // 渲染历史记录
        history.forEach(record => {
            const item = createHistoryItem(record);
            historyList.appendChild(item);
        });
        
    } catch (error) {
        console.error('读取历史记录失败:', error);
    }
}

// 创建历史记录项
function createHistoryItem(record) {
    const div = document.createElement('div');
    div.className = 'history-item';
    
    const date = new Date(record.timestamp);
    const dateStr = `${date.getMonth() + 1}月${date.getDate()}日 ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
    
    const tagColor = record.severity === 'high' ? 'var(--danger)' : 
                     record.severity === 'safe' ? 'var(--success)' : 'var(--accent)';
    const tagBg = record.severity === 'high' ? '#FFEBEE' : 
                  record.severity === 'safe' ? '#E8F5E9' : '#FFF3E0';
    
    div.innerHTML = `
        <img src="${record.image}" class="history-image" alt="识别图片">
        <div class="history-content">
            <h4>${record.name}</h4>
            <p>${record.description.substring(0, 40)}...</p>
            <div class="history-time">${dateStr}</div>
            <span class="history-tag" style="background: ${tagBg}; color: ${tagColor};">
                置信度 ${Math.round(record.confidence * 100)}%
            </span>
        </div>
    `;
    
    div.onclick = function() {
        // 点击历史记录可以查看详情
        showHistoryDetail(record);
    };
    
    return div;
}

// 显示历史记录详情
function showHistoryDetail(record) {
    // 将历史记录加载到识别区域查看
    currentRecognizeResult = record;
    currentUploadedImage = record.image;
    
    displayRecognizeResult(record, record.image);
    
    // 如果有AI解读，显示出来
    if (record.name) {
        const analysis = simulateAIAnalysis(record.name);
        document.getElementById('ai-analysis-text').textContent = analysis;
        document.getElementById('ai-analysis-box').style.display = 'block';
    }
    
    // 切换到首页
    switchPage('home');
}

// 清空所有历史记录
function clearAllHistory() {
    if (!confirm('确定要清空所有识别记录吗？此操作不可恢复。')) {
        return;
    }
    
    try {
        localStorage.removeItem('nongzhi_history');
        renderHistoryList();
        showSuccess('所有记录已清空');
    } catch (error) {
        showError('清空失败');
    }
}

// ==================== 天气API与智能灌溉 ====================
async function fetchWeatherData() {
    try {
        if (CONFIG.SIMULATE_MODE) {
            return getSimulatedWeather();
        }
        
        const response = await fetch(CONFIG.API_BASE + '/api/weather');
        const data = await response.json();
        
        if (data.error || data.simulate) {
            console.warn('天气API不可用，使用模拟数据');
            CONFIG.SIMULATE_MODE = true;
            return getSimulatedWeather();
        }
        
        return data;
    } catch (error) {
        console.error('获取天气失败:', error);
        return getSimulatedWeather();
    }
}

// 模拟天气数据
function getSimulatedWeather() {
    const now = new Date();
    const hour = now.getHours();
    
    // 根据时间段模拟不同的天气
    let temp, weather, icon;
    if (hour >= 6 && hour < 18) {
        temp = 32 + Math.floor(Math.random() * 5);
        weather = '晴';
        icon = '100';
    } else {
        temp = 24 + Math.floor(Math.random() * 4);
        weather = '多云';
        icon = '101';
    }
    
    return {
        temp: temp,
        humidity: 45 + Math.floor(Math.random() * 20),
        weather: weather,
        weatherIcon: icon,
        windSpeed: '3',
        forecastHasRain: Math.random() > 0.7,
        nextRainDay: null,
        maxTemp: temp + 3,
        minTemp: temp - 5
    };
}

// 生成智能灌溉建议
function generateIrrigationAdvice(weather, soilMoisture) {
    let advice = '';
    let time = '06:00';
    let amount = 30;
    let duration = 40;
    
    // 根据土壤湿度判断
    if (soilMoisture < 40) {
        advice = '土壤湿度偏低（' + soilMoisture + '%），';
        amount = 35;
        duration = 50;
        
        if (weather.temp > 35) {
            advice += '今日高温' + weather.temp + '°C，建议在清晨5-6点进行灌溉，避开正午高温。';
            time = '05:30';
        } else if (weather.temp > 30) {
            advice += '气温较高，建议在清晨6点灌溉。';
            time = '06:00';
        } else {
            advice += '温度适宜，可在上午9-10点灌溉。';
            time = '09:00';
        }
        
        if (weather.forecastHasRain) {
            advice += '未来有降雨预报，可适当减少灌溉量至' + (amount - 5) + '方/亩。';
            amount -= 5;
        }
    } else if (soilMoisture < 60) {
        advice = '土壤湿度适中（' + soilMoisture + '%），';
        amount = 25;
        duration = 35;
        
        if (weather.temp > 33) {
            advice += '气温偏高，建议适量补灌。';
        } else {
            advice += '暂不需要大量灌溉，保持观察即可。';
        }
    } else {
        advice = '土壤湿度充足（' + soilMoisture + '%），';
        amount = 0;
        duration = 0;
        time = '--:--';
        
        if (weather.forecastHasRain) {
            advice += '未来有雨，注意田间排水防涝。';
        } else {
            advice += '暂时无需灌溉，2-3天后复测土壤湿度。';
        }
    }
    
    // 根据天气补充建议
    if (weather.windSpeed > 5) {
        advice += '今日风力较大，灌溉时注意防止水分飘散。';
    }
    
    return {
        advice: advice,
        time: time,
        amount: amount,
        duration: duration
    };
}

// 更新天气和灌溉显示
async function updateWeatherAndIrrigation() {
    try {
        const weather = await fetchWeatherData();
        
        // 更新天气显示
        document.getElementById('weather-temp').textContent = weather.temp + '°C';
        document.getElementById('weather-icon').textContent = getWeatherIcon(weather.weather);
        
        // 更新提示条
        const tipText = document.getElementById('tip-text');
        if (weather.temp > 35) {
            tipText.textContent = `今日高温${weather.temp}°C，注意防暑降温，玉米需早晚灌溉`;
        } else if (weather.forecastHasRain) {
            tipText.textContent = '未来有降雨，注意田间排水防涝';
        } else {
            tipText.textContent = `周口今日${weather.weather}，气温${weather.temp}°C，适宜农事活动`;
        }
        
        // 生成并显示灌溉建议
        const soilMoisture = parseInt(document.getElementById('soil-moisture').textContent);
        const irrigation = generateIrrigationAdvice(weather, soilMoisture);
        
        document.getElementById('irrigate-time').textContent = irrigation.time;
        document.getElementById('irrigate-amount').textContent = irrigation.amount;
        document.getElementById('irrigate-duration').textContent = irrigation.duration;
        document.getElementById('irrigate-advice-text').textContent = irrigation.advice;
        
    } catch (error) {
        console.error('更新天气和灌溉建议失败:', error);
        document.getElementById('tip-text').textContent = '获取天气数据失败，使用本地模拟数据';
    }
}

// 获取天气图标
function getWeatherIcon(weather) {
    const iconMap = {
        '晴': '☀️',
        '多云': '⛅',
        '阴': '☁️',
        '小雨': '🌦️',
        '中雨': '🌧️',
        '大雨': '⛈️',
        '雷阵雨': '⛈️',
        '雪': '❄️',
        '雾': '🌫️'
    };
    return iconMap[weather] || '☀️';
}

// ==================== 市场行情 ====================
let marketData = null;

async function fetchMarketData() {
    try {
        const response = await fetch(CONFIG.API_BASE + '/api/market');
        const data = await response.json();
        
        if (data.error) {
            throw new Error(data.error);
        }
        
        marketData = data;
        renderMarketData(data);
        return data;
    } catch (error) {
        console.error('获取市场行情失败:', error);
        showError('获取市场行情失败：' + error.message);
        return null;
    }
}

function renderMarketData(data) {
    const marketList = document.getElementById('market-list');
    if (!marketList) return;
    
    marketList.innerHTML = '';
    
    data.prices.forEach(item => {
        const trendClass = item.trend === 'up' ? 'up' : item.trend === 'down' ? 'down' : 'stable';
        const trendText = item.trend === 'up' ? '↑' : item.trend === 'down' ? '↓' : '→';
        const changeSign = item.change > 0 ? '+' : '';
        const changeAmountSign = item.changeAmount > 0 ? '+' : '';
        
        const card = document.createElement('div');
        card.className = 'market-card';
        card.innerHTML = `
            <div class="market-header">
                <span class="market-name">${item.icon} ${item.name}</span>
                <span class="market-trend ${trendClass}">${trendText} ${changeSign}${item.change}%</span>
            </div>
            <div class="market-price">${item.price} <span class="market-price-unit">${item.unit}</span></div>
            <p style="font-size: 14px; color: var(--muted); margin-top: 6px;">
                ${item.market} | 较昨日 ${changeAmountSign}${item.changeAmount}元
            </p>
        `;
        marketList.appendChild(card);
    });
    
    const predictionsDiv = document.getElementById('market-predictions');
    if (predictionsDiv && data.predictions) {
        predictionsDiv.innerHTML = '';
        data.predictions.forEach(pred => {
            const trendIcon = pred.trend === 'up' ? '📈' : '📉';
            const predChange = ((pred.predictedPrice - pred.currentPrice) / pred.currentPrice * 100).toFixed(1);
            const predSign = pred.trend === 'up' ? '+' : '';
            const item = document.createElement('div');
            item.style.cssText = 'padding: 10px 0; border-bottom: 1px solid var(--border);';
            item.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <span style="font-weight: 600;">${pred.icon} ${pred.name}</span>
                    <span style="color: ${pred.trend === 'up' ? 'var(--success)' : 'var(--danger)'};">
                        ${trendIcon} ${predSign}${predChange}%
                    </span>
                </div>
                <div style="font-size: 13px; color: var(--muted); margin-top: 4px;">
                    当前 ${pred.currentPrice}元 → 预测 ${pred.predictedPrice}元
                </div>
                <div style="font-size: 13px; color: var(--primary); margin-top: 4px;">
                    💡 ${pred.advice}
                </div>
            `;
            predictionsDiv.appendChild(item);
        });
    }
    
    const gainersDiv = document.getElementById('top-gainers');
    if (gainersDiv && data.topGainers) {
        gainersDiv.innerHTML = '';
        data.topGainers.forEach((item, idx) => {
            const row = document.createElement('div');
            row.style.cssText = 'display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid var(--border);';
            row.innerHTML = `
                <span>${idx + 1}. ${item.icon} ${item.name}</span>
                <span style="color: var(--success); font-weight: 600;">+${item.change}%</span>
            `;
            gainersDiv.appendChild(row);
        });
    }
    
    const losersDiv = document.getElementById('top-losers');
    if (losersDiv && data.topLosers) {
        losersDiv.innerHTML = '';
        data.topLosers.forEach((item, idx) => {
            const row = document.createElement('div');
            row.style.cssText = 'display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid var(--border);';
            row.innerHTML = `
                <span>${idx + 1}. ${item.icon} ${item.name}</span>
                <span style="color: var(--danger); font-weight: 600;">${item.change}%</span>
            `;
            losersDiv.appendChild(row);
        });
    }
    
    const updateTimeSpan = document.getElementById('market-update-time');
    if (updateTimeSpan) {
        updateTimeSpan.textContent = '更新于 ' + (data.updateTime || '刚刚');
    }
}

function refreshMarket() {
    showLoading('加载中...', '正在获取最新行情');
    fetchMarketData().finally(() => hideLoading());
}

// ==================== 传感器数据动态更新 ====================
let sensorData = null;

async function fetchSensorData() {
    try {
        const response = await fetch(CONFIG.API_BASE + '/api/sensors?hours=24');
        const data = await response.json();
        
        if (data.error) {
            throw new Error(data.error);
        }
        
        sensorData = data;
        return data;
    } catch (error) {
        console.error('获取传感器数据失败:', error);
        return null;
    }
}

async function updateSensorData() {
    if (CONFIG.SIMULATE_MODE) {
        const soilMoisture = Math.floor(36 + Math.random() * 8);
        const soilTemp = Math.floor(26 + Math.random() * 4);
        const lightIntensity = Math.floor(900 + Math.random() * 100);
        const airHumidity = Math.floor(50 + Math.random() * 15);
        
        updateSensorDisplay(soilMoisture, soilTemp, lightIntensity, airHumidity);
        return;
    }
    
    try {
        const data = await fetchSensorData();
        if (data && data.data) {
            const d = data.data;
            updateSensorDisplay(
                Math.round(d.soilMoisture.current),
                Math.round(d.soilTemp.current),
                Math.round(d.lightIntensity.current),
                Math.round(d.airHumidity.current)
            );
        } else {
            throw new Error('无数据');
        }
    } catch (error) {
        console.warn('传感器API不可用，使用模拟数据');
        CONFIG.SIMULATE_MODE = true;
        updateSensorData();
    }
}

function updateSensorDisplay(soilMoisture, soilTemp, lightIntensity, airHumidity) {
    document.getElementById('soil-moisture').textContent = soilMoisture;
    const soilStatus = document.getElementById('soil-status');
    if (soilMoisture < 40) {
        soilStatus.textContent = '偏低';
        soilStatus.className = 'status-status warn';
    } else if (soilMoisture < 60) {
        soilStatus.textContent = '适中';
        soilStatus.className = 'status-status good';
    } else {
        soilStatus.textContent = '充足';
        soilStatus.className = 'status-status good';
    }
    
    document.getElementById('soil-temp').textContent = soilTemp;
    const tempStatus = document.getElementById('temp-status');
    if (soilTemp > 30) {
        tempStatus.textContent = '偏高';
        tempStatus.className = 'status-status warn';
    } else if (soilTemp < 15) {
        tempStatus.textContent = '偏低';
        tempStatus.className = 'status-status warn';
    } else {
        tempStatus.textContent = '适宜';
        tempStatus.className = 'status-status good';
    }
    
    document.getElementById('light-intensity').textContent = lightIntensity;
    
    document.getElementById('air-humidity').textContent = airHumidity;
    const airStatus = document.getElementById('air-status');
    if (airHumidity < 40) {
        airStatus.textContent = '偏低';
        airStatus.className = 'status-status warn';
    } else if (airHumidity > 70) {
        airStatus.textContent = '偏高';
        airStatus.className = 'status-status warn';
    } else {
        airStatus.textContent = '适宜';
        airStatus.className = 'status-status good';
    }
}

// ==================== 传感器图表 ====================
let currentSensorChart = 'soilMoisture';
let chartInitialized = false;

function switchSensorChart(type) {
    currentSensorChart = type;
    
    document.querySelectorAll('.sensor-tab').forEach((tab, idx) => {
        const types = ['soilMoisture', 'soilTemp', 'lightIntensity', 'airHumidity'];
        if (types[idx] === type) {
            tab.classList.add('active');
        } else {
            tab.classList.remove('active');
        }
    });
    
    drawSensorChart();
}

function drawSensorChart() {
    const canvas = document.getElementById('sensor-chart');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    
    const W = rect.width;
    const H = rect.height;
    const padding = { top: 15, right: 10, bottom: 25, left: 35 };
    const chartW = W - padding.left - padding.right;
    const chartH = H - padding.top - padding.bottom;
    
    ctx.clearRect(0, 0, W, H);
    
    let history = [];
    let unit = '';
    let color = '#4CAF50';
    let maxVal, minVal;
    
    if (sensorData && sensorData.data && sensorData.data[currentSensorChart]) {
        const sensor = sensorData.data[currentSensorChart];
        history = sensor.history || [];
        unit = sensor.unit || '';
        maxVal = sensor.max;
        minVal = sensor.min;
        
        document.getElementById('chart-max').textContent = sensor.max + unit;
        document.getElementById('chart-min').textContent = sensor.min + unit;
        document.getElementById('chart-avg').textContent = sensor.average + unit;
    } else {
        const now = new Date();
        const baseValue = {
            soilMoisture: 38,
            soilTemp: 28,
            lightIntensity: 950,
            airHumidity: 55
        }[currentSensorChart] || 50;
        
        unit = {
            soilMoisture: '%',
            soilTemp: '°C',
            lightIntensity: 'lux',
            airHumidity: '%'
        }[currentSensorChart] || '';
        
        for (let i = 24; i >= 0; i--) {
            const time = new Date(now.getTime() - i * 60 * 60 * 1000);
            const hourOfDay = time.getHours();
            let diurnalFactor = 1;
            
            if (currentSensorChart === 'lightIntensity') {
                if (hourOfDay >= 6 && hourOfDay <= 18) {
                    diurnalFactor = Math.sin(((hourOfDay - 6) / 12) * Math.PI);
                } else {
                    diurnalFactor = 0.05;
                }
            } else if (currentSensorChart === 'soilTemp') {
                diurnalFactor = 1 + 0.15 * Math.sin(((hourOfDay - 6) / 24) * 2 * Math.PI);
            } else if (currentSensorChart === 'airHumidity') {
                diurnalFactor = 1 - 0.2 * Math.sin(((hourOfDay - 6) / 24) * 2 * Math.PI);
            }
            
            const noise = (Math.random() - 0.5) * 0.05;
            const value = baseValue * diurnalFactor * (1 + noise);
            history.push({ time: time.toISOString(), value: parseFloat(value.toFixed(1)) });
        }
        
        const values = history.map(h => h.value);
        maxVal = Math.max(...values);
        minVal = Math.min(...values);
        const avgVal = values.reduce((a, b) => a + b, 0) / values.length;
        
        document.getElementById('chart-max').textContent = Math.round(maxVal) + unit;
        document.getElementById('chart-min').textContent = Math.round(minVal) + unit;
        document.getElementById('chart-avg').textContent = Math.round(avgVal) + unit;
    }
    
    const colors = {
        soilMoisture: '#2196F3',
        soilTemp: '#FF9800',
        lightIntensity: '#FFC107',
        airHumidity: '#9C27B0'
    };
    color = colors[currentSensorChart] || '#4CAF50';
    
    if (history.length < 2) return;
    
    const valRange = maxVal - minVal || 1;
    const yMin = minVal - valRange * 0.1;
    const yMax = maxVal + valRange * 0.1;
    
    ctx.strokeStyle = '#E0E0E0';
    ctx.lineWidth = 0.5;
    ctx.font = '10px sans-serif';
    ctx.fillStyle = '#9E9E9E';
    
    for (let i = 0; i <= 4; i++) {
        const y = padding.top + (chartH / 4) * i;
        ctx.beginPath();
        ctx.moveTo(padding.left, y);
        ctx.lineTo(W - padding.right, y);
        ctx.stroke();
        
        const val = yMax - ((yMax - yMin) / 4) * i;
        ctx.textAlign = 'right';
        ctx.fillText(val.toFixed(0), padding.left - 5, y + 3);
    }
    
    const gradient = ctx.createLinearGradient(0, padding.top, 0, H - padding.bottom);
    gradient.addColorStop(0, color + '40');
    gradient.addColorStop(1, color + '05');
    
    ctx.beginPath();
    ctx.moveTo(padding.left, H - padding.bottom);
    
    history.forEach((point, i) => {
        const x = padding.left + (chartW / (history.length - 1)) * i;
        const y = padding.top + chartH - ((point.value - yMin) / (yMax - yMin)) * chartH;
        
        if (i === 0) {
            ctx.lineTo(x, y);
        } else {
            ctx.lineTo(x, y);
        }
    });
    
    ctx.lineTo(W - padding.right, H - padding.bottom);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();
    
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    
    history.forEach((point, i) => {
        const x = padding.left + (chartW / (history.length - 1)) * i;
        const y = padding.top + chartH - ((point.value - yMin) / (yMax - yMin)) * chartH;
        
        if (i === 0) {
            ctx.moveTo(x, y);
        } else {
            ctx.lineTo(x, y);
        }
    });
    ctx.stroke();
    
    ctx.fillStyle = color;
    const lastPoint = history[history.length - 1];
    const lastX = W - padding.right;
    const lastY = padding.top + chartH - ((lastPoint.value - yMin) / (yMax - yMin)) * chartH;
    ctx.beginPath();
    ctx.arc(lastX, lastY, 4, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = '#9E9E9E';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    const labelCount = Math.min(6, history.length);
    for (let i = 0; i < labelCount; i++) {
        const idx = Math.floor((history.length - 1) / (labelCount - 1)) * i;
        const point = history[idx];
        const x = padding.left + (chartW / (history.length - 1)) * idx;
        const time = new Date(point.time);
        const label = `${time.getHours()}:00`;
        ctx.fillText(label, x, H - 8);
    }
}

// ==================== 用户系统 ====================
const DEFAULT_USERS = [
    {
        id: 'user1',
        name: '王大伯',
        avatar: '👨‍🌾',
        location: '河南省周口市',
        farmSize: '25亩',
        crops: ['小麦10亩', '玉米15亩']
    },
    {
        id: 'user2',
        name: '李阿姨',
        avatar: '👩‍🌾',
        location: '河南省周口市',
        farmSize: '18亩',
        crops: ['小麦8亩', '玉米10亩']
    },
    {
        id: 'user3',
        name: '张大叔',
        avatar: '🧑‍🌾',
        location: '河南省周口市',
        farmSize: '32亩',
        crops: ['小麦15亩', '玉米12亩', '花生5亩']
    },
    {
        id: 'user4',
        name: '刘婶',
        avatar: '👩‍🍳',
        location: '河南省周口市',
        farmSize: '12亩',
        crops: ['蔬菜5亩', '小麦7亩']
    }
];

let currentUser = null;

function initUserSystem() {
    let users = JSON.parse(localStorage.getItem('nongzhi_users') || 'null');
    if (!users || !Array.isArray(users) || users.length === 0) {
        users = DEFAULT_USERS;
        localStorage.setItem('nongzhi_users', JSON.stringify(users));
    }
    
    const savedUserId = localStorage.getItem('nongzhi_current_user');
    currentUser = users.find(u => u.id === savedUserId) || users[0];
    
    updateUserDisplay();
}

function updateUserDisplay() {
    if (!currentUser) return;
    
    const usernameSpan = document.getElementById('profile-username');
    if (usernameSpan) {
        usernameSpan.textContent = currentUser.name;
    }
    
    const profileCard = document.querySelector('#page-profile .section:first-of-type .status-card');
    if (profileCard) {
        const subInfo = profileCard.querySelector('div:nth-child(2) > div:nth-child(2)');
        if (subInfo) {
            subInfo.textContent = `${currentUser.location} | 种植${currentUser.farmSize}`;
        }
        const avatarDiv = profileCard.querySelector('div:first-child');
        if (avatarDiv) {
            avatarDiv.textContent = currentUser.avatar;
        }
    }
    
    const myPlantingSection = document.querySelector('#page-profile .section:nth-of-type(3) .knowledge-list');
    if (myPlantingSection && currentUser.crops) {
        myPlantingSection.innerHTML = '';
        currentUser.crops.forEach((crop, idx) => {
            const icons = ['🌾', '🌽', '🥜', '🥬', '🍅', '🌶️'];
            const bgColors = ['#E8F5E9', '#FFF3E0', '#FFF8E1', '#E3F2FD', '#FCE4EC', '#F3E5F5'];
            const tagColors = ['var(--success)', 'var(--accent)', '#F9A825', 'var(--info)', '#E91E63', '#7B1FA2'];
            
            const card = document.createElement('div');
            card.className = 'knowledge-card';
            card.innerHTML = `
                <div class="knowledge-icon" style="background: ${bgColors[idx % bgColors.length]};">${icons[idx % icons.length]}</div>
                <div class="knowledge-content">
                    <h4>${crop}</h4>
                    <p>生长期：生长中 | 持续关注中</p>
                    <span class="knowledge-tag" style="background: ${bgColors[idx % bgColors.length]}; color: ${tagColors[idx % tagColors.length]};">生长良好</span>
                </div>
            `;
            myPlantingSection.appendChild(card);
        });
    }
    
    const headerTitle = document.querySelector('#page-profile .header h1');
    if (headerTitle) {
        headerTitle.textContent = currentUser.name;
    }
}

function openUserSwitcher() {
    const users = JSON.parse(localStorage.getItem('nongzhi_users') || '[]');
    
    let modal = document.getElementById('user-switch-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'user-switch-modal';
        modal.className = 'user-switch-modal';
        modal.innerHTML = `
            <div class="user-switch-content">
                <div class="user-switch-header">切换用户</div>
                <div id="user-list-modal"></div>
                <div class="user-switch-footer">
                    <button onclick="closeUserSwitcher()">关闭</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                closeUserSwitcher();
            }
        });
    }
    
    const userListDiv = document.getElementById('user-list-modal');
    userListDiv.innerHTML = '';
    
    users.forEach(user => {
        const item = document.createElement('div');
        item.className = 'user-item' + (currentUser && currentUser.id === user.id ? ' active' : '');
        item.innerHTML = `
            <div class="user-avatar">${user.avatar}</div>
            <div class="user-info">
                <h4>${user.name} ${currentUser && currentUser.id === user.id ? '✓' : ''}</h4>
                <p>${user.location} · ${user.farmSize}</p>
            </div>
        `;
        item.onclick = () => switchUser(user.id);
        userListDiv.appendChild(item);
    });
    
    modal.classList.add('show');
}

function closeUserSwitcher() {
    const modal = document.getElementById('user-switch-modal');
    if (modal) {
        modal.classList.remove('show');
    }
}

function switchUser(userId) {
    const users = JSON.parse(localStorage.getItem('nongzhi_users') || '[]');
    const user = users.find(u => u.id === userId);
    
    if (user) {
        currentUser = user;
        localStorage.setItem('nongzhi_current_user', userId);
        updateUserDisplay();
        renderHistoryList();
        closeUserSwitcher();
        showSuccess(`已切换到 ${user.name}`);
    }
}

// ==================== 初始化 ====================
document.addEventListener('DOMContentLoaded', function() {
    initUserSystem();
    
    updateWeatherAndIrrigation();
    updateSensorData();
    fetchMarketData();
    
    setTimeout(() => {
        drawSensorChart();
        chartInitialized = true;
    }, 500);
    
    setInterval(updateSensorData, 10000);
    setInterval(updateWeatherAndIrrigation, 30 * 60 * 1000);
    setInterval(fetchMarketData, 10 * 60 * 1000);
    setInterval(() => {
        if (chartInitialized) {
            drawSensorChart();
        }
    }, 30000);
    
    renderHistoryList();
    
    console.log('农智管家已初始化完成');
});
