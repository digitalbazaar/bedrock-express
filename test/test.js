/*!
 * Copyright 2022 - 2024 Digital Bazaar, Inc.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
import * as bedrock from '@bedrock/core';
import {asyncHandler, middleware} from '@bedrock/express';
import path from 'node:path';
import {servers} from '@bedrock/server';
import '@bedrock/https-agent';

const {acceptableContent} = middleware;
const {util: {BedrockError}} = bedrock;

// track the request objects node emits so tests can verify that express
// handlers receive the same objects (node 26.11.0+ asserts on this identity)
const nodeRequests = new WeakSet();
bedrock.events.on('bedrock.ready', () => {
  servers.https.prependListener('request', req => nodeRequests.add(req));
});

bedrock.events.on('bedrock-express.configure.static', () => {
  bedrock.config.express.static.push({
    route: '/static/foo',
    path: path.join(import.meta.dirname, 'static', 'foo.html'),
    file: true,
    cors: true
  });
  bedrock.config.express.static.push({
    route: '/static',
    path: path.join(import.meta.dirname, 'static'),
    cors: {
      exposedHeaders: ['Date', 'Location', 'Content-Length']
    }
  });
  bedrock.config.express.static.push({
    route: '/static',
    path: path.join(import.meta.dirname, 'static', 'baz.html'),
    cors: {
      exposedHeaders: ['Date', 'Location', 'Content-Length']
    }
  });
  bedrock.config.express.static.push(
    path.join(import.meta.dirname, 'static'));
});

bedrock.events.on('bedrock-express.configure.routes', app => {
  app.get('/test', asyncHandler(async (req, res) => {
    res.json({success: true});
  }));
  // reports whether `req` and `res.req` are the request object node emitted
  app.get('/request-identity', asyncHandler(async (req, res) => {
    res.json({
      isNodeRequest: nodeRequests.has(req),
      isResponseRequest: res.req === req
    });
  }));
  // echoes the route param and the raw request url so tests can verify that
  // encoded path params are preserved and that `req.url` is not decoded
  app.get('/encoded-param/:id', asyncHandler(async (req, res) => {
    res.json({id: req.params.id, url: req.url, originalUrl: req.originalUrl});
  }));
  // echoes the raw request url and originalUrl for any path beneath it so
  // tests can verify the adapter does exactly what express itself does to
  // `req.url`: no decode, no duplicate-slash collapse, no semicolon handling
  app.get('/echo-url/*', asyncHandler(async (req, res) => {
    res.json({url: req.url, originalUrl: req.originalUrl, path: req.path});
  }));
  // sends twice; the second send must be a no-op (no throw, no duplicate
  // response)
  app.get('/double-send', asyncHandler(async (req, res) => {
    res.json({order: 'first'});
    res.json({order: 'second'});
  }));
  // eslint-disable-next-line no-unused-vars
  app.get('/permission-denied-error', asyncHandler(async (req, res) => {
    throw new BedrockError('Permission denied.', 'PermissionDenied', {
      public: true,
      httpStatusCode: 403
    });
  }));
  // eslint-disable-next-line no-unused-vars
  app.get('/not-found-error', asyncHandler(async (req, res) => {
    throw new BedrockError('Not Found.', 'NotFound', {
      public: true
    });
  }));
  // eslint-disable-next-line no-unused-vars
  app.get('/non-bedrock-error', asyncHandler(async (req, res) => {
    throw new Error('non-bedrock error.');
  }));
  // eslint-disable-next-line no-unused-vars
  app.get('/internal-bad-request-error', asyncHandler(async (req, res) => {
    const err = new Error('Internal request failed.');
    err.status = 400;
    throw err;
  }));
  // eslint-disable-next-line no-unused-vars
  app.get('/unhandled-error', asyncHandler(async (req, res) => {
    const err = new BedrockError('Not Found.', 'NotFound', {
      public: true
    });
    err.status = 404;
    throw err;
  }));
  app.post('/acceptable-content',
    acceptableContent('json', '+json'),
    asyncHandler(async (req, res) => {
      res.json({success: true});
    }));
  app.post('/acceptable-content-string-options',
    acceptableContent('json'),
    asyncHandler(async (req, res) => {
      res.json({success: true});
    }));
  app.post('/acceptable-content-array-options',
    acceptableContent(['json', '+json']),
    asyncHandler(async (req, res) => {
      res.json({success: true});
    }));
  // test JSON parser limits ...
  app.post('/json-size-limit/1b',
    acceptableContent('json', '+json'),
    asyncHandler(async (req, res) => {
      res.json({success: true});
    }));
  app.post('/json-size-limit/100b',
    acceptableContent('json', '+json'),
    asyncHandler(async (req, res) => {
      res.json({success: true});
    }));
  app.post('/json-size-limit/101kb',
    acceptableContent('json', '+json'),
    asyncHandler(async (req, res) => {
      res.json({success: true});
    }));
  app.post('/json-size-limit/any/101kb/some/path',
    acceptableContent('json', '+json'),
    asyncHandler(async (req, res) => {
      res.json({success: true});
    }));
  app.post('/json-size-limit/instances/:instanceId',
    acceptableContent('json', '+json'),
    asyncHandler(async (req, res) => {
      res.json({success: true});
    }));
  app.post('/json-size-limit/instances/:instanceId/101kb/some/path',
    acceptableContent('json', '+json'),
    asyncHandler(async (req, res) => {
      res.json({success: true});
    }));
  app.post('/json-size-limit/instances/:instanceId/102kb/some/path',
    acceptableContent('json', '+json'),
    asyncHandler(async (req, res) => {
      res.json({success: true});
    }));
  // uses default of 100kb
  app.post('/json-size-limit/any/100kb/some/path',
    acceptableContent('json', '+json'),
    asyncHandler(async (req, res) => {
      res.json({success: true});
    }));
});

import '@bedrock/test';
bedrock.start();
