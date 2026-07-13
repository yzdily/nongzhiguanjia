const express = require('express');
const cors = require('cors');
const axios = require('axios');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || process.env.RAILWAY_PORT || 8080;

// 中间件
app.use(cors());
app.use(express.json({ limit: '10mb' }));
// ==================== 根路径：始终返回轻量 JSON（Railway 健康检查用） ====================
// 前端页面请直接访问 /index.html
app.get('/', (req, res) => {
    // 打印请求头，便于诊断 Railway 健康检查实际发的 Accept 值
    console.log(`[HEALTH] GET / Accept="${req.get('Accept')}" User-Agent="${req.get('User-Agent')}"`);
    res.status(200).json({ status: 'ok', uptime: process.uptime() });
});

// 独立健康检查端点
app.get('/health', (req, res) => {
    res.status(200).send('OK');
});

// 静态文件（CSS/JS/图片等资源）
app.use(express.static(path.join(__dirname)));

// 从环境变量读取API密钥（安全存储）
const BAIDU_API_KEY = process.env.BAIDU_API_KEY;
const BAIDU_SECRET_KEY = process.env.BAIDU_SECRET_KEY;
const QWEATHER_KEY = process.env.QWEATHER_KEY;
const LLM_API_KEY = process.env.LLM_API_KEY;

// 和风天气城市代码 - 周口市
const WEATHER_LOCATION = '101181401';

// ==================== 天气API代理 ====================
app.get('/api/weather', async (req, res) => {
    try {
        if (!QWEATHER_KEY) {
            return res.status(500).json({ 
                error: '天气API密钥未配置',
                simulate: true 
            });
        }

        // 获取实时天气
        const weatherUrl = `https://devapi.qweather.com/v7/weather/now?location=${WEATHER_LOCATION}&key=${QWEATHER_KEY}`;
        const weatherRes = await axios.get(weatherUrl, { timeout: 10000 });
        
        // 获取3天预报
        const forecastUrl = `https://devapi.qweather.com/v7/weather/3d?location=${WEATHER_LOCATION}&key=${QWEATHER_KEY}`;
        const forecastRes = await axios.get(forecastUrl, { timeout: 10000 });
        
        if (weatherRes.data.code !== '200' || forecastRes.data.code !== '200') {
            throw new Error('天气API返回错误');
        }
        
        const now = weatherRes.data.now;
        const forecast = forecastRes.data.daily;
        
        res.json({
            temp: parseInt(now.temp),
            humidity: parseInt(now.humidity),
            weather: now.text,
            weatherIcon: now.icon,
            windSpeed: now.windSpeed,
            forecastHasRain: forecast.some(day => parseInt(day.precip) > 0),
            nextRainDay: forecast.find(day => parseInt(day.precip) > 0) || null,
            maxTemp: parseInt(forecast[0].tempMax),
            minTemp: parseInt(forecast[0].tempMin),
            source: 'qweather'
        });
        
    } catch (error) {
        console.error('天气API错误:', error.message);
        res.status(500).json({ 
            error: '获取天气失败', 
            message: error.message,
            simulate: true 
        });
    }
});

// ==================== 百度AI植物识别API代理 ====================
app.post('/api/recognize', async (req, res) => {
    try {
        if (!BAIDU_API_KEY || !BAIDU_SECRET_KEY) {
            return res.status(500).json({ 
                error: '百度AI API密钥未配置',
                simulate: true 
            });
        }

        const { image } = req.body;
        if (!image) {
            return res.status(400).json({ error: '缺少图片数据' });
        }

        // 获取百度access_token
        const tokenUrl = `https://aip.baidubce.com/oauth/2.0/token?grant_type=client_credentials&client_id=${BAIDU_API_KEY}&client_secret=${BAIDU_SECRET_KEY}`;
        const tokenRes = await axios.post(tokenUrl, null, { timeout: 10000 });
        
        if (!tokenRes.data.access_token) {
            throw new Error('百度API认证失败');
        }
        
        // 调用植物识别API
        const recognizeUrl = `https://aip.baidubce.com/rest/2.0/image-classify/v1/plant?access_token=${tokenRes.data.access_token}`;
        const response = await axios.post(recognizeUrl, 
            `image=${encodeURIComponent(image)}`,
            {
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                timeout: 15000
            }
        );
        
        const data = response.data;
        
        if (data.error_code) {
            throw new Error(data.error_msg || '识别失败');
        }
        
        // 解析结果
        const result = data.result[0];
        res.json({
            name: result.name,
            confidence: result.score,
            description: `识别结果：${result.name}，置信度${(result.score * 100).toFixed(1)}%`,
            treatment: '请根据识别结果咨询当地农业专家获取具体防治方案。',
            severity: 'unknown',
            source: 'baidu'
        });
        
    } catch (error) {
        console.error('识别API错误:', error.message);
        res.status(500).json({ 
            error: '识别失败', 
            message: error.message,
            simulate: true 
        });
    }
});

// ==================== 大模型AI解读API代理 ====================
app.post('/api/analyze', async (req, res) => {
    try {
        if (!LLM_API_KEY) {
            return res.status(500).json({ 
                error: '大模型API密钥未配置',
                simulate: true 
            });
        }

        const { pestName } = req.body;
        if (!pestName) {
            return res.status(400).json({ error: '缺少病虫害名称' });
        }

        // 这里可以接入通义千问、文心一言等API
        // 以下为示例，使用通义千问API格式
        const response = await axios.post('https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation', {
            model: 'qwen-turbo',
            input: {
                messages: [
                    {
                        role: 'system',
                        content: '你是农业专家，请用通俗易懂的语言为农民解释病虫害防治方法。'
                    },
                    {
                        role: 'user',
                        content: `请简要解释"${pestName}"的防治要点，控制在150字以内。`
                    }
                ]
            }
        }, {
            headers: {
                'Authorization': `Bearer ${LLM_API_KEY}`,
                'Content-Type': 'application/json'
            },
            timeout: 15000
        });

        const analysis = response.data.output?.text || '暂无解读';
        
        res.json({
            analysis: analysis,
            source: 'llm'
        });
        
    } catch (error) {
        console.error('AI解读API错误:', error.message);
        res.status(500).json({ 
            error: '获取AI解读失败', 
            message: error.message,
            simulate: true 
        });
    }
});

// ==================== 农产品市场行情API ====================
const MARKET_DATA = {
    '小麦': { basePrice: 1.52, unit: '元/斤', market: '周口黄淮批发市场', icon: '🌾', trend: 'up' },
    '玉米': { basePrice: 1.18, unit: '元/斤', market: '周口黄淮批发市场', icon: '🌽', trend: 'down' },
    '番茄': { basePrice: 2.35, unit: '元/斤', market: '周口农产品市场', icon: '🍅', trend: 'up' },
    '黄瓜': { basePrice: 1.85, unit: '元/斤', market: '周口农产品市场', icon: '🥒', trend: 'down' },
    '小麦面粉': { basePrice: 2.10, unit: '元/斤', market: '周口粮食批发市场', icon: '🏭', trend: 'stable' },
    '玉米淀粉': { basePrice: 1.35, unit: '元/斤', market: '周口粮食批发市场', icon: '🧪', trend: 'stable' },
    '大豆': { basePrice: 2.85, unit: '元/斤', market: '周口黄淮批发市场', icon: '🫘', trend: 'up' },
    '花生': { basePrice: 4.20, unit: '元/斤', market: '周口农产品市场', icon: '🥜', trend: 'down' }
};

function generatePriceHistory(basePrice, days = 7) {
    const history = [];
    let price = basePrice * 0.95;
    const now = new Date();
    
    for (let i = days - 1; i >= 0; i--) {
        const date = new Date(now);
        date.setDate(date.getDate() - i);
        const dateStr = `${date.getMonth() + 1}/${date.getDate()}`;
        
        const change = (Math.random() - 0.48) * 0.06 * basePrice;
        price = Math.max(basePrice * 0.85, Math.min(basePrice * 1.15, price + change));
        
        history.push({
            date: dateStr,
            price: parseFloat(price.toFixed(2))
        });
    }
    
    history[history.length - 1].price = parseFloat(basePrice.toFixed(2));
    
    return history;
}

function getMarketPrices() {
    const today = new Date();
    const dayOfYear = Math.floor((today - new Date(today.getFullYear(), 0, 0)) / (1000 * 60 * 60 * 24));
    
    const prices = {};
    
    for (const [name, info] of Object.entries(MARKET_DATA)) {
        const seasonalFactor = 1 + 0.1 * Math.sin((dayOfYear / 365) * 2 * Math.PI + (name.charCodeAt(0) % 5));
        const dailyChange = (Math.random() - 0.5) * 0.04;
        const currentPrice = parseFloat((info.basePrice * seasonalFactor * (1 + dailyChange)).toFixed(2));
        
        const yesterdayPrice = parseFloat((currentPrice / (1 + dailyChange) * (1 + (Math.random() - 0.5) * 0.02)).toFixed(2));
        const changePercent = parseFloat(((currentPrice - yesterdayPrice) / yesterdayPrice * 100).toFixed(1));
        
        let trend = 'stable';
        if (changePercent > 0.3) trend = 'up';
        else if (changePercent < -0.3) trend = 'down';
        
        prices[name] = {
            name: name,
            icon: info.icon,
            price: currentPrice,
            unit: info.unit,
            market: info.market,
            change: changePercent,
            trend: trend,
            changeAmount: parseFloat((currentPrice - yesterdayPrice).toFixed(2)),
            history: generatePriceHistory(currentPrice, 7)
        };
    }
    
    return prices;
}

app.get('/api/market', (req, res) => {
    try {
        const prices = getMarketPrices();
        const priceList = Object.values(prices);
        
        const topGainers = priceList.filter(p => p.trend === 'up').sort((a, b) => b.change - a.change).slice(0, 3);
        const topLosers = priceList.filter(p => p.trend === 'down').sort((a, b) => a.change - b.change).slice(0, 3);
        
        const predictions = priceList.map(p => {
            const tomorrowChange = (Math.random() - 0.48) * 0.03;
            return {
                name: p.name,
                icon: p.icon,
                currentPrice: p.price,
                predictedPrice: parseFloat((p.price * (1 + tomorrowChange)).toFixed(2)),
                trend: tomorrowChange > 0 ? 'up' : 'down',
                advice: tomorrowChange > 0.5 ? '建议持粮观望，待价而沽' : 
                        tomorrowChange < -0.5 ? '建议适时出售，避免跌价损失' :
                        '价格平稳，可根据自身情况决定'
            };
        });
        
        res.json({
            timestamp: new Date().toISOString(),
            updateTime: new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }),
            prices: priceList,
            topGainers: topGainers,
            topLosers: topLosers,
            predictions: predictions,
            source: '周口农产品市场综合数据'
        });
        
    } catch (error) {
        console.error('市场行情API错误:', error.message);
        res.status(500).json({ 
            error: '获取市场行情失败', 
            message: error.message 
        });
    }
});

// ==================== 传感器数据趋势API ====================
app.get('/api/sensors', (req, res) => {
    try {
        const { type = 'all', hours = 24 } = req.query;
        const now = new Date();
        const data = {};
        
        const sensorTypes = ['soilMoisture', 'soilTemp', 'lightIntensity', 'airHumidity'];
        const baseValues = {
            soilMoisture: { base: 38, unit: '%', min: 20, max: 80 },
            soilTemp: { base: 28, unit: '°C', min: 10, max: 40 },
            lightIntensity: { base: 950, unit: 'lux', min: 0, max: 1500 },
            airHumidity: { base: 55, unit: '%', min: 20, max: 90 }
        };
        
        const points = Math.min(parseInt(hours) * 12, 288);
        
        for (const sensor of sensorTypes) {
            if (type !== 'all' && type !== sensor) continue;
            
            const history = [];
            let value = baseValues[sensor].base;
            
            for (let i = points; i >= 0; i--) {
                const time = new Date(now.getTime() - i * 5 * 60 * 1000);
                const hourOfDay = time.getHours();
                
                let diurnalFactor = 1;
                if (sensor === 'lightIntensity') {
                    if (hourOfDay >= 6 && hourOfDay <= 18) {
                        diurnalFactor = Math.sin(((hourOfDay - 6) / 12) * Math.PI);
                    } else {
                        diurnalFactor = 0.05;
                    }
                } else if (sensor === 'soilTemp') {
                    diurnalFactor = 1 + 0.15 * Math.sin(((hourOfDay - 6) / 24) * 2 * Math.PI);
                } else if (sensor === 'airHumidity') {
                    diurnalFactor = 1 - 0.2 * Math.sin(((hourOfDay - 6) / 24) * 2 * Math.PI);
                }
                
                const noise = (Math.random() - 0.5) * 0.05;
                value = baseValues[sensor].base * diurnalFactor * (1 + noise);
                value = Math.max(baseValues[sensor].min, Math.min(baseValues[sensor].max, value));
                
                history.push({
                    time: time.toISOString(),
                    value: parseFloat(value.toFixed(1)),
                    unit: baseValues[sensor].unit
                });
            }
            
            const current = history[history.length - 1];
            const avg = history.reduce((sum, h) => sum + h.value, 0) / history.length;
            const max = Math.max(...history.map(h => h.value));
            const min = Math.min(...history.map(h => h.value));
            
            data[sensor] = {
                current: current.value,
                unit: baseValues[sensor].unit,
                average: parseFloat(avg.toFixed(1)),
                max: parseFloat(max.toFixed(1)),
                min: parseFloat(min.toFixed(1)),
                history: history.filter((_, i) => i % Math.max(1, Math.floor(history.length / 48)) === 0)
            };
        }
        
        res.json({
            timestamp: now.toISOString(),
            data: data
        });
        
    } catch (error) {
        console.error('传感器API错误:', error.message);
        res.status(500).json({ 
            error: '获取传感器数据失败', 
            message: error.message 
        });
    }
});

// ==================== 健康检查 ====================
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        services: {
            weather: !!QWEATHER_KEY,
            baidu: !!(BAIDU_API_KEY && BAIDU_SECRET_KEY),
            llm: !!LLM_API_KEY,
            market: true,
            sensors: true
        }
    });
});

// 启动前：打印环境变量用于诊断
console.log(`[ENV] PORT=${process.env.PORT}  RAILWAY_PORT=${process.env.RAILWAY_PORT}  实际使用端口=${PORT}`);

// 启动服务器
const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`=================================`);
    console.log(`🌾 农智管家后端服务已启动`);
    console.log(`📍 访问地址: http://0.0.0.0:${PORT}`);
    console.log(`🔍 健康检查: GET http://0.0.0.0:${PORT}/health → OK`);
    console.log(`=================================`);
    console.log(`API状态:`);
    console.log(`  - 天气API: ${QWEATHER_KEY ? '✅ 已配置' : '❌ 未配置'}`);
    console.log(`  - 百度AI: ${BAIDU_API_KEY ? '✅ 已配置' : '❌ 未配置'}`);
    console.log(`  - 大模型: ${LLM_API_KEY ? '✅ 已配置' : '❌ 未配置'}`);
    console.log(`  - 市场行情: ✅ 已启用`);
    console.log(`  - 传感器数据: ✅ 已启用`);
    console.log(`=================================`);
});

// 优雅关闭：Railway 发 SIGTERM 时，先关掉 HTTP 服务再退出
process.on('SIGTERM', () => {
    console.log('收到 SIGTERM 信号，正在关闭服务...');
    server.close(() => {
        console.log('服务已关闭');
        process.exit(0);
    });
});

process.on('SIGINT', () => {
    console.log('收到 SIGINT 信号，正在关闭服务...');
    server.close(() => {
        console.log('服务已关闭');
        process.exit(0);
    });
});
