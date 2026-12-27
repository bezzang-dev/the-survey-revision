package com.thesurvey.api.config;

import org.redisson.Redisson;
import org.redisson.api.RedissonClient;
import org.redisson.config.Config;
import org.redisson.spring.cache.CacheConfig;
import org.redisson.spring.cache.RedissonSpringCacheManager;
import org.redisson.spring.data.connection.RedissonConnectionFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.session.data.redis.config.annotation.web.http.EnableRedisHttpSession;

import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;

@Configuration
// Outside of the transaction: evict after commit, so that the old data is not cached again.
@EnableCaching(order = 0)
@EnableRedisHttpSession
@Profile("!test")
public class RedissonConfig {

    @Value("${spring.data.redis.host:localhost}")
    private String redisHost;

    @Value("${spring.data.redis.port:6379}")
    private int redisPort;

    @Bean
    RedissonConnectionFactory redissonConnectionFactory(RedissonClient redisson) {
        return new RedissonConnectionFactory(redisson);
    }

    @Bean
    RedissonClient redissonClient() {
        Config config = new Config();
        config.useSingleServer()
                .setAddress(String.format("redis://%s:%d", redisHost, redisPort));
//        config.useSentinelServers()
//                .setMasterName("mymaster")
//                .addSentinelAddress("redis://127.0.0.1:26379", "redis://127.0.0.1:26380", "redis://127.0.0.1:26381");

        return Redisson.create(config);
    }

    @Bean
    CacheManager cacheManager(RedissonClient redissonClient) {
        Map<String, CacheConfig> config = new HashMap<>();
        // Nothing evicts the list when a survey reaches its end date, so it may show ended surveys for this long.
        config.put("surveyListCache", new CacheConfig(
                TimeUnit.MINUTES.toMillis(1),    // TTL 1 minute
                TimeUnit.SECONDS.toMillis(30)    // Max idle time 30 seconds
        ));
        config.put("surveyCache", new CacheConfig(
                TimeUnit.MINUTES.toMillis(30),   // TTL 30 minutes
                TimeUnit.MINUTES.toMillis(10)    // Max idle time 10 minutes
        ));
        return new RedissonSpringCacheManager(redissonClient, config);
    }
}
