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
    { duration: '1m', target: 100 },   // Базове навантаження
    { duration: '1m', target: 200 },   // Підвищене навантаження
    { duration: '1m30s', target: 350 }, // Високе навантаження
    { duration: '1m30s', target: 500 }, // Екстремальне навантаження (пошук точки відмови)
    { duration: '1m', target: 0 },     // Відновлення (cool-down)
  ],
  thresholds: {
    ...STRESS_THRESHOLDS,
  },
  userAgent: 'K6-StressTest/1.0',
};

export default function () {
  listTravelPlans();
  thinkTime(0.2, 0.5);

  const planData = generateTravelPlan();
  const plan = createTravelPlan(planData);
  if (!plan) {
    return;
  }
  const planId = plan.id;
  thinkTime(0.2, 0.5);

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
      name: `Stress ${location.name}`,
      version: location.version,
    });
  }

  thinkTime(0.2, 0.5);

  const refreshedPlan = getTravelPlan(planId);
  if (refreshedPlan) {
    updateTravelPlan(planId, {
      ...planData,
      title: `Stress ${planData.title}`,
      version: refreshedPlan.version,
    });
  }

  deleteTravelPlan(planId);
}
