import { sleep } from 'k6';
import { SMOKE_THRESHOLDS } from '../config/endpoints.js';
import {
  checkHealth,
  createTravelPlan,
  getTravelPlan,
  addLocation,
  updateLocation,
  updateTravelPlan,
  deleteTravelPlan,
  listTravelPlans,
  verifyPlanDeleted,
  thinkTime,
} from '../utils/api-client.js';
import {
  generateTravelPlan,
  generateLocation,
} from '../utils/data-generator.js';

export const options = {
  stages: [
    { duration: '5s', target: 2 },
    { duration: '10s', target: 5 },
    { duration: '5s', target: 0 },
  ],

  thresholds: {
    ...SMOKE_THRESHOLDS,
    'http_req_duration': ['p(95)<2000'],
    'http_req_failed{type:write}': ['rate==0'],
    'http_req_failed{type:read}': ['rate<0.12'],
    'api_errors': ['rate==0'],
    'checks': ['rate>0.90'],
  },

  userAgent: 'K6-SmokeTest/1.0',
};

export default function () {
  // 1. HEALTH CHECK
  const isHealthy = checkHealth();
  if (!isHealthy) {
    console.error('❌ API health check failed!');
    return;
  }

  thinkTime(0.5, 1);

  // 2. СПИСОК ПЛАНІВ
  listTravelPlans();

  thinkTime(0.5, 1);

  // 3. СТВОРЕННЯ TRAVEL PLAN
  const planData = generateTravelPlan();
  planData.title = 'Smoke Test Plan';

  const plan = createTravelPlan(planData);
  if (!plan) {
    deleteTravelPlan(plan?.id);
    return;
  }

  const planId = plan.id;
  thinkTime(0.5, 1);

  // 4. ЧИТАННЯ TRAVEL PLAN
  const retrievedPlan = getTravelPlan(planId);
  if (!retrievedPlan) {
    deleteTravelPlan(planId);
    return;
  }

  thinkTime(0.5, 1);

  // 5. ДОДАВАННЯ ЛОКАЦІЇ
  const locationData = generateLocation();
  locationData.name = 'Smoke Test Location';

  const location = addLocation(planId, locationData);
  if (!location) {
    deleteTravelPlan(planId);
    return;
  }

  thinkTime(0.5, 1);

  // 5.1 ОНОВЛЕННЯ ЛОКАЦІЇ З ОПТИМІСТИЧНИМ БЛОКУВАННЯМ (актуальна version)
  const locationUpdateData = {
    ...locationData,
    name: 'Updated Smoke Test Location',
    version: location.version,
  };

  const updatedLocation = updateLocation(location.id, locationUpdateData);
  if (!updatedLocation || updatedLocation.conflict) {
    console.error(`❌ Failed to update location ${location.id}`);
    deleteTravelPlan(planId);
    return;
  }

  // 5.2 ПЕРЕВІРКА КОНФЛІКТУ ВЕРСІЙ ЛОКАЦІЇ (застаріла version -> 409 Conflict)
  const staleLocationUpdate = {
    ...locationData,
    name: 'Stale Version Location Update',
    version: location.version,
  };
  updateLocation(location.id, staleLocationUpdate, true);

  thinkTime(0.5, 1);

  // 6. ОНОВЛЕННЯ TRAVEL PLAN
  const planAfterLocationAdd = getTravelPlan(planId);
  if (!planAfterLocationAdd) {
    deleteTravelPlan(planId);
    return;
  }

  const updateData = {
    ...planData,
    title: 'Updated Smoke Test Plan',
    version: planAfterLocationAdd.version,
  };

  const updated = updateTravelPlan(planId, updateData);
  if (!updated || updated.conflict) {
    deleteTravelPlan(planId);
    return;
  }

  thinkTime(0.5, 1);

  // 7. ВИДАЛЕННЯ TRAVEL PLAN
  const deleted = deleteTravelPlan(planId);
  if (!deleted) {
    return;
  }

  thinkTime(0.5, 1);

  // 8. ПЕРЕВІРКА ВИДАЛЕННЯ
  verifyPlanDeleted(planId);

  sleep(1);
}

export function setup() {
  console.log('='.repeat(80));
  console.log('🔥 SMOKE TEST - Basic Functionality Check (with Locations Optimistic Locking)');
  console.log('='.repeat(80));
}

export function teardown(data) {
  console.log('='.repeat(80));
  console.log('🔥 SMOKE TEST COMPLETED');
  console.log('='.repeat(80));
}
