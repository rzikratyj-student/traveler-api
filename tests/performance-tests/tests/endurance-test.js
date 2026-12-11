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
    { duration: '2m', target: 50 },  // Плавний вихід на робоче навантаження
    { duration: '26m', target: 50 }, // Тривале стабільне навантаження (перевірка витоків пам'яті та БД)
    { duration: '2m', target: 0 },   // Плавне завершення
  ],
  thresholds: {
    ...DEFAULT_THRESHOLDS,
    'http_req_failed{type:read}': ['rate<0.01'],
    'http_req_failed{type:write}': ['rate<0.01'],
    'api_errors': ['rate<0.01'],
  },
  userAgent: 'K6-EnduranceTest/1.0',
};

export default function () {
  listTravelPlans();
  thinkTime(0.5, 1.5);

  const planData = generateTravelPlan();
  const plan = createTravelPlan(planData);
  if (!plan) {
    return;
  }
  const planId = plan.id;
  thinkTime(0.5, 1);

  const currentPlan = getTravelPlan(planId);
  if (!currentPlan) {
    deleteTravelPlan(planId);
    return;
  }

  const locationData = generateLocation();
  const location = addLocation(planId, locationData);
  if (location) {
    updateLocation(location.id, {
      ...locationData,
      name: `Endurance ${location.name}`,
      version: location.version,
    });
  }

  thinkTime(0.5, 1);

  const refreshedPlan = getTravelPlan(planId);
  if (refreshedPlan) {
    updateTravelPlan(planId, {
      ...planData,
      title: `Endurance ${planData.title}`,
      version: refreshedPlan.version,
    });
  }

  thinkTime(0.5, 1);

  deleteTravelPlan(planId);
}
