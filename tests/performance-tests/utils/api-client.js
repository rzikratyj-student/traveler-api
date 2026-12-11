/**
 * API Client
 * Допоміжні функції для роботи з Travel Planner API
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';
import { ENDPOINTS, DEFAULT_HEADERS } from '../config/endpoints.js';

export const errorRate = new Rate('api_errors');
export const conflictRate = new Rate('optimistic_lock_conflicts');

function makeRequest(method, url, body = null, expectedStatuses = [200], operationType = 'read') {
  const statuses = Array.isArray(expectedStatuses) ? expectedStatuses : [expectedStatuses];

  const params = {
    headers: DEFAULT_HEADERS,
    tags: {
      type: operationType,
      endpoint: url.replace(/\/[0-9a-f-]{36}/g, '/:id'),
    },
    responseCallback: http.expectedStatuses(...statuses),
  };

  let response;
  if (body) {
    response = http.request(method, url, JSON.stringify(body), params);
  } else {
    response = http.request(method, url, null, params);
  }

  const statusCheck = check(response, {
    [`status is one of [${statuses.join(',')}]`]: (r) => statuses.includes(r.status),
  });

  if (!statusCheck) {
    errorRate.add(1);
  } else {
    errorRate.add(0);
  }

  if (response.status === 409) {
    conflictRate.add(1);
  }

  return response;
}

export function createTravelPlan(planData) {
  const response = makeRequest('POST', ENDPOINTS.TRAVEL_PLANS, planData, 201, 'write');

  const success = check(response, {
    'plan created successfully': (r) => r.status === 201,
    'plan has valid UUID': (r) => {
      if (r.status !== 201) return false;
      try {
        const body = JSON.parse(r.body);
        return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(body.id);
      } catch (e) {
        return false;
      }
    },
    'plan has version 1': (r) => {
      if (r.status !== 201) return false;
      try {
        const body = JSON.parse(r.body);
        return body.version === 1;
      } catch (e) {
        return false;
      }
    },
  });

  if (response.status !== 201 || !success) {
    return null;
  }

  try {
    return JSON.parse(response.body);
  } catch (e) {
    return null;
  }
}

export function getTravelPlan(planId) {
  const response = makeRequest('GET', ENDPOINTS.TRAVEL_PLAN_BY_ID(planId), null, 200, 'read');

  const checksPassed = check(response, {
    'plan retrieved successfully': (r) => r.status === 200,
    'plan has locations array': (r) => {
      if (r.status !== 200) return false;
      try {
        const body = JSON.parse(r.body);
        return Array.isArray(body.locations);
      } catch (e) {
        return false;
      }
    },
  });

  if (response.status !== 200 || !checksPassed) {
    return null;
  }

  try {
    return JSON.parse(response.body);
  } catch (e) {
    return null;
  }
}

export function verifyPlanDeleted(planId) {
  const response = makeRequest('GET', ENDPOINTS.TRAVEL_PLAN_BY_ID(planId), null, 404, 'read');

  return check(response, {
    'plan is deleted (404)': (r) => r.status === 404,
  });
}

export function updateTravelPlan(planId, updateData) {
  const response = makeRequest('PUT', ENDPOINTS.TRAVEL_PLAN_BY_ID(planId), updateData, [200, 409], 'write');

  check(response, {
    'plan updated successfully': (r) => r.status === 200,
    'version incremented': (r) => {
      if (r.status !== 200) return false;
      const body = JSON.parse(r.body);
      return body.version === updateData.version + 1;
    },
  });

  if (response.status === 200) {
    return JSON.parse(response.body);
  }

  if (response.status === 409) {
    return { conflict: true, body: JSON.parse(response.body) };
  }

  return null;
}

export function deleteTravelPlan(planId) {
  const response = makeRequest('DELETE', ENDPOINTS.TRAVEL_PLAN_BY_ID(planId), null, 204, 'write');

  return check(response, {
    'plan deleted successfully': (r) => r.status === 204,
  });
}

export function addLocation(planId, locationData) {
  const response = makeRequest('POST', ENDPOINTS.LOCATIONS_FOR_PLAN(planId), locationData, 201, 'write');

  const success = check(response, {
    'location created successfully': (r) => r.status === 201,
    'location has visit_order': (r) => {
      if (r.status !== 201) return false;
      try {
        const body = JSON.parse(r.body);
        return body.visit_order >= 1;
      } catch (e) {
        return false;
      }
    },
    'location linked to plan': (r) => {
      if (r.status !== 201) return false;
      try {
        const body = JSON.parse(r.body);
        return body.travel_plan_id === planId;
      } catch (e) {
        return false;
      }
    },
    'location has version 1': (r) => {
      if (r.status !== 201) return false;
      try {
        const body = JSON.parse(r.body);
        return body.version === 1;
      } catch (e) {
        return false;
      }
    },
  });

  if (response.status !== 201 || !success) {
    return null;
  }

  try {
    return JSON.parse(response.body);
  } catch (e) {
    return null;
  }
}

export function updateLocation(locationId, updateData, expectConflict = false) {
  const expectedStatuses = expectConflict ? [409] : [200, 409];
  const response = makeRequest('PUT', ENDPOINTS.LOCATION_BY_ID(locationId), updateData, expectedStatuses, 'write');

  if (expectConflict) {
    check(response, {
      'location optimistic lock conflict (409)': (r) => r.status === 409,
      'location conflict returns current_version': (r) => {
        if (r.status !== 409) return false;
        const body = JSON.parse(r.body);
        return typeof body.current_version === 'number' && body.current_version > updateData.version;
      },
    });
  } else {
    check(response, {
      'location updated successfully': (r) => r.status === 200,
      'location version incremented': (r) => {
        if (r.status !== 200) return false;
        const body = JSON.parse(r.body);
        return body.version === updateData.version + 1;
      },
    });
  }

  if (response.status === 200) {
    return JSON.parse(response.body);
  }

  if (response.status === 409) {
    return { conflict: true, body: JSON.parse(response.body) };
  }

  return null;
}

export function deleteLocation(locationId) {
  const response = makeRequest('DELETE', ENDPOINTS.LOCATION_BY_ID(locationId), null, 204, 'write');

  return check(response, {
    'location deleted successfully': (r) => r.status === 204,
  });
}

export function listTravelPlans() {
  const response = makeRequest('GET', ENDPOINTS.TRAVEL_PLANS, null, 200, 'read');

  check(response, {
    'plans list retrieved': (r) => r.status === 200,
  });

  if (response.status === 200) {
    return JSON.parse(response.body);
  }
  return null;
}

export function checkHealth() {
  const response = makeRequest('GET', ENDPOINTS.HEALTH, null, 200, 'read');

  return check(response, {
    'API is healthy': (r) => r.status === 200,
    'status is healthy': (r) => {
      if (r.status !== 200) return false;
      const body = JSON.parse(r.body);
      return body.status === 'healthy' || body.status === 'ok';
    },
  });
}

export function testValidation(method, url, invalidData) {
  const response = makeRequest(method, url, invalidData, 400, 'write');

  return check(response, {
    'validation error returned': (r) => r.status === 400,
    'error message present': (r) => {
      if (r.status !== 400) return false;
      const body = JSON.parse(r.body);
      return body.error && body.error.includes('Validation');
    },
  });
}

export function thinkTime(min = 1, max = 3) {
  const duration = Math.random() * (max - min) + min;
  sleep(duration);
}
