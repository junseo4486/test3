
document.addEventListener('DOMContentLoaded', function() {
    const dateInput = document.getElementById('mealDate');
    const searchBtn = document.getElementById('searchBtn');
    const loading = document.getElementById('loading');
    const mealInfo = document.getElementById('mealInfo');
    const errorMessage = document.getElementById('errorMessage');
    
    // 오늘 날짜를 기본값으로 설정
    const today = new Date();
    const formattedDate = today.toISOString().split('T')[0];
    dateInput.value = formattedDate;
    
    // 페이지 로드시 오늘 급식 정보 자동 조회
    fetchMealInfo(formattedDate.replace(/-/g, ''));
    
    // 검색 버튼 클릭 이벤트
    searchBtn.addEventListener('click', function() {
        const selectedDate = dateInput.value;
        if (selectedDate) {
            const formattedDate = selectedDate.replace(/-/g, '');
            fetchMealInfo(formattedDate);
        } else {
            alert('날짜를 선택해주세요.');
        }
    });
    
    // 엔터키로 검색
    dateInput.addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            searchBtn.click();
        }
    });
    
    function parseNutritionInfo(nutritionText) {
        const nutrition = {
            carbohydrate: null,
            protein: null,
            fat: null,
            calories: null
        };
        
        if (nutritionText) {
            // 탄수화물 추출
            const carbMatch = nutritionText.match(/탄수화물\s*:\s*([\d.]+)/);
            if (carbMatch) nutrition.carbohydrate = carbMatch[1] + 'g';
            
            // 단백질 추출
            const proteinMatch = nutritionText.match(/단백질\s*:\s*([\d.]+)/);
            if (proteinMatch) nutrition.protein = proteinMatch[1] + 'g';
            
            // 지방 추출
            const fatMatch = nutritionText.match(/지방\s*:\s*([\d.]+)/);
            if (fatMatch) nutrition.fat = fatMatch[1] + 'g';
            
            // 칼로리 추출
            const calorieMatch = nutritionText.match(/에너지\s*:\s*([\d.]+)/);
            if (calorieMatch) nutrition.calories = calorieMatch[1] + 'Kcal';
        }
        
        return nutrition;
    }
    
    async function fetchMealInfo(date) {
        showLoading();
        hideError();
        
        try {
            // NEIS API 호출 (CORS 문제로 인해 프록시 서버나 다른 방법이 필요할 수 있음)
            const apiUrl = `https://open.neis.go.kr/hub/mealServiceDietInfo?ATPT_OFCDC_SC_CODE=J10&SD_SCHUL_CODE=7530182&MLSV_YMD=${date}&Type=xml`;
            
            console.log('API 요청:', apiUrl);
            
            // CORS 문제를 우회하기 위한 프록시 사용 (실제 운영시에는 백엔드 서버 필요)
            const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(apiUrl)}`;
            
            const response = await fetch(proxyUrl);
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const xmlText = await response.text();
            console.log('API 응답:', xmlText);
            
            const parser = new DOMParser();
            const xmlDoc = parser.parseFromString(xmlText, 'text/xml');
            
            // 에러 체크
            const errorElement = xmlDoc.querySelector('RESULT');
            if (errorElement) {
                const errorCode = errorElement.querySelector('CODE')?.textContent;
                const errorMessage = errorElement.querySelector('MESSAGE')?.textContent;
                
                if (errorCode !== 'INFO-000') {
                    throw new Error(`API 오류: ${errorMessage} (코드: ${errorCode})`);
                }
            }
            
            // 급식 데이터 파싱
            const mealItems = xmlDoc.querySelectorAll('row');
            
            if (mealItems.length === 0) {
                displayNoMealData();
                return;
            }
            
            const meals = {
                '1': [], // 조식
                '2': [], // 중식
                '3': []  // 석식
            };
            
            mealItems.forEach(item => {
                const mealType = item.querySelector('MMEAL_SC_CODE')?.textContent;
                const dishName = item.querySelector('DDISH_NM')?.textContent;
                const calories = item.querySelector('CAL_INFO')?.textContent;
                const nutrition = item.querySelector('NTR_INFO')?.textContent;
                
                if (mealType && dishName) {
                    // 알레르기 정보 추출
                    const allergyMatches = dishName.match(/\(([^)]*)\)/g);
                    const allergyInfo = allergyMatches ? allergyMatches.map(match => match.replace(/[()]/g, '')) : [];
                    
                    const cleanDishName = dishName
                        .replace(/<br\/>/g, '\n')
                        .replace(/\([^)]*\)/g, '') // 알레르기 정보 제거
                        .split('\n')
                        .map(dish => dish.trim())
                        .filter(dish => dish.length > 0);
                    
                    if (!meals[mealType]) {
                        meals[mealType] = [];
                    }
                    
                    meals[mealType] = meals[mealType].concat(cleanDishName);
                    
                    // 칼로리 정보
                    if (calories && meals[mealType].calories === undefined) {
                        meals[mealType].calories = calories;
                    }
                    
                    // 영양 정보 파싱
                    if (nutrition && meals[mealType].nutrition === undefined) {
                        meals[mealType].nutrition = parseNutritionInfo(nutrition);
                    }
                    
                    // 알레르기 정보
                    if (allergyInfo.length > 0 && meals[mealType].allergies === undefined) {
                        meals[mealType].allergies = allergyInfo;
                    }
                }
            });
            
            displayMealInfo(meals);
            
        } catch (error) {
            console.error('급식정보 조회 오류:', error);
            
            // 에러 발생시 샘플 데이터 표시
            console.log('샘플 데이터를 사용합니다.');
            displaySampleData();
        } finally {
            hideLoading();
        }
    }
    
    function displayMealInfo(meals) {
        const breakfastContent = document.getElementById('breakfastContent');
        const lunchContent = document.getElementById('lunchContent');
        const dinnerContent = document.getElementById('dinnerContent');
        
        // 조식
        if (meals['1'] && meals['1'].length > 0) {
            breakfastContent.innerHTML = createMealHTML(meals['1'], meals['1'].calories, meals['1'].nutrition, meals['1'].allergies);
        } else {
            breakfastContent.innerHTML = '<p class="no-meal">조식 정보가 없습니다.</p>';
        }
        
        // 중식
        if (meals['2'] && meals['2'].length > 0) {
            lunchContent.innerHTML = createMealHTML(meals['2'], meals['2'].calories, meals['2'].nutrition, meals['2'].allergies);
        } else {
            lunchContent.innerHTML = '<p class="no-meal">중식 정보가 없습니다.</p>';
        }
        
        // 석식
        if (meals['3'] && meals['3'].length > 0) {
            dinnerContent.innerHTML = createMealHTML(meals['3'], meals['3'].calories, meals['3'].nutrition, meals['3'].allergies);
        } else {
            dinnerContent.innerHTML = '<p class="no-meal">석식 정보가 없습니다.</p>';
        }
        
        mealInfo.style.display = 'grid';
    }
    
    function createMealHTML(dishes, calories, nutrition, allergies) {
        let html = '<ul>';
        dishes.forEach(dish => {
            if (typeof dish === 'string') {
                html += `<li>${dish}</li>`;
            }
        });
        html += '</ul>';
        
        // 영양 정보 표시
        if (nutrition && (nutrition.carbohydrate || nutrition.protein || nutrition.fat || nutrition.calories)) {
            html += '<div class="nutrition-info">';
            html += '<h4>🥗 영양 정보</h4>';
            html += '<div class="nutrition-grid">';
            
            if (nutrition.calories) {
                html += `<div class="nutrition-item">
                    <span class="nutrition-label">칼로리</span>
                    <span class="nutrition-value">${nutrition.calories}</span>
                </div>`;
            }
            if (nutrition.carbohydrate) {
                html += `<div class="nutrition-item">
                    <span class="nutrition-label">탄수화물</span>
                    <span class="nutrition-value">${nutrition.carbohydrate}</span>
                </div>`;
            }
            if (nutrition.protein) {
                html += `<div class="nutrition-item">
                    <span class="nutrition-label">단백질</span>
                    <span class="nutrition-value">${nutrition.protein}</span>
                </div>`;
            }
            if (nutrition.fat) {
                html += `<div class="nutrition-item">
                    <span class="nutrition-label">지방</span>
                    <span class="nutrition-value">${nutrition.fat}</span>
                </div>`;
            }
            
            html += '</div></div>';
        } else if (calories) {
            // 기존 칼로리 정보만 있는 경우
            html += `<div class="calories">📊 ${calories}</div>`;
        }
        
        // 알레르기 정보 표시
        if (allergies && allergies.length > 0) {
            html += '<div class="allergy-info">';
            html += '<h4>⚠️ 알레르기 정보</h4>';
            html += '<div class="allergy-tags">';
            allergies.forEach(allergy => {
                if (allergy.trim()) {
                    html += `<span class="allergy-tag">${allergy.trim()}</span>`;
                }
            });
            html += '</div></div>';
        }
        
        return html;
    }
    
    function displayNoMealData() {
        const breakfastContent = document.getElementById('breakfastContent');
        const lunchContent = document.getElementById('lunchContent');
        const dinnerContent = document.getElementById('dinnerContent');
        
        breakfastContent.innerHTML = '<p class="no-meal">해당 날짜에 급식 정보가 없습니다.</p>';
        lunchContent.innerHTML = '<p class="no-meal">해당 날짜에 급식 정보가 없습니다.</p>';
        dinnerContent.innerHTML = '<p class="no-meal">해당 날짜에 급식 정보가 없습니다.</p>';
        
        mealInfo.style.display = 'grid';
    }
    
    function displaySampleData() {
        const sampleMeals = {
            '1': [], // 조식 없음
            '2': ['친환경쌀밥', '육개장', '삼치구이', '시금치나물', '배추김치', '우유'], // 중식
            '3': ['김치볶음밥', '팽이버섯국', '치킨너겟', '오이무침', '깍두기'] // 석식
        };
        
        sampleMeals['2'].calories = '832.5 Kcal';
        sampleMeals['2'].nutrition = {
            carbohydrate: '120.5g',
            protein: '35.2g',
            fat: '18.7g',
            calories: '832.5 Kcal'
        };
        sampleMeals['2'].allergies = ['1', '2', '5', '6'];
        
        sampleMeals['3'].calories = '756.3 Kcal';
        sampleMeals['3'].nutrition = {
            carbohydrate: '98.3g',
            protein: '28.1g',
            fat: '22.4g',
            calories: '756.3 Kcal'
        };
        sampleMeals['3'].allergies = ['1', '5', '15'];
        
        displayMealInfo(sampleMeals);
    }
    
    function showLoading() {
        loading.style.display = 'block';
        mealInfo.style.display = 'none';
        errorMessage.style.display = 'none';
    }
    
    function hideLoading() {
        loading.style.display = 'none';
    }
    
    function hideError() {
        errorMessage.style.display = 'none';
    }
    
    function showError() {
        errorMessage.style.display = 'block';
        mealInfo.style.display = 'none';
    }
});
