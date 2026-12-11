import { DEFAULT_THRESHOLDS } from '../config/endpoints.js';
import {
  listTravelPlans,
  createTravelPlan,
  getTravelPlan,
  addLocation,
  updateLocation,
  updateTravelPlan,
  deleteTravelPlan,
  thinkTime,
} from '../utils/api-client.js';
import {
  generateTravelPlan,
  generateLocation,
} from '../utils/data-generator.js';

export const options = {
  stages: [
    { duration: '1m', target: 100 }, // Поступове наростання до 100 користувачів
    { duration: '3m', target: 100 }, // Утримання пікового навантаження
    { duration: '1m', target: 0 },   // Плавне зниження
  ],
  thresholds: {
    ...DEFAULT_THRESHOLDS,
    'http_req_failed{type:read}': ['rate<0.01'],
    'http_req_failed{type:write}': ['rate<0.01'],
    'api_errors': ['rate<0.01'],
  },
  userAgent: 'K6-LoadTest/1.0',
};

export default function () {
  // 1. Отримання списку планів
  listTravelPlans();
  thinkTime(0.5, 1.5);

  // 2. Створення плану подорожі
  const planData = generateTravelPlan();
  const plan = createTravelPlan(planData);
  if (!plan) {
    return;
  }
  const planId = plan.id;
  thinkTime(0.5, 1);

  // 3. Читання плану за ID
  const currentPlan = getTravelPlan(planId);
  if (!currentPlan) {
    deleteTravelPlan(planId);
    return;
  }

  // 4. Додавання локації
  const locationData = generateLocation();
  const location = addLocation(planId, locationData);
  if (location) {
    // 5. Оновлення локації з перевіркою версії
    updateLocation(location.id, {
      ...locationData,
      name: `Updated ${location.name}`,
      version: location.version,
    });
  }

  thinkTime(0.5, 1);

  // 6. Оновлення плану з актуальною версією
  const refreshedPlan = getTravelPlan(planId);
  if (refreshedPlan) {
    updateTravelPlan(planId, {
      ...planData,
      title: `Updated ${planData.title}`,
      version: refreshedPlan.version,
    });
  }

  thinkTime(0.5, 1);

  // 7. Очищення тестових даних
  deleteTravelPlan(planId);
}
