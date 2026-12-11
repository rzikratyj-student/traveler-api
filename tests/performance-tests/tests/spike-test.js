import { STRESS_THRESHOLDS } from '../config/endpoints.js';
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
    { duration: '30s', target: 10 },  // Спокійний базовий трафік
    { duration: '15s', target: 300 }, // Різкий спайк (стрибок до 300 VUs)
    { duration: '1m30s', target: 300 }, // Утримання пікового сплеску
    { duration: '15s', target: 10 },  // Різкий спад навантаження
    { duration: '1m', target: 10 },   // Фаза відновлення системи
    { duration: '15s', target: 0 },   // Завершення
  ],
  thresholds: {
    ...STRESS_THRESHOLDS,
  },
  userAgent: 'K6-SpikeTest/1.0',
};

export default function () {
  listTravelPlans();
  thinkTime(0.3, 0.8);

  const planData = generateTravelPlan();
  const plan = createTravelPlan(planData);
  if (!plan) {
    return;
  }
  const planId = plan.id;
  thinkTime(0.3, 0.8);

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
      name: `Spike ${location.name}`,
      version: location.version,
    });
  }

  thinkTime(0.3, 0.8);

  const refreshedPlan = getTravelPlan(planId);
  if (refreshedPlan) {
    updateTravelPlan(planId, {
      ...planData,
      title: `Spike ${planData.title}`,
      version: refreshedPlan.version,
    });
  }

  deleteTravelPlan(planId);
}
